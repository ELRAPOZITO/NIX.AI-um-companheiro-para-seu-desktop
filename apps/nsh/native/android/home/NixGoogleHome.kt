package com.superlooi.nsh

import android.accounts.Account
import android.app.Activity
import android.app.Fragment
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Build
import android.view.View
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.lifecycle.lifecycleScope
import com.google.home.FactoryRegistry
import com.google.home.ForcePermissionFlow
import com.google.home.Home
import com.google.home.HomeClient
import com.google.home.HomeConfig
import com.google.home.HomeException
import com.google.home.PermissionsResultStatus
import com.google.home.PermissionsState
import com.google.home.UserAccount
import com.google.home.matter.standard.BasicVideoPlayerDevice
import com.google.home.matter.standard.CastingVideoPlayerDevice
import com.google.home.matter.standard.ColorTemperatureLightDevice
import com.google.home.matter.standard.DimmableLightDevice
import com.google.home.matter.standard.ExtendedColorLightDevice
import com.google.home.matter.standard.OnOff
import com.google.home.matter.standard.OnOffLightDevice
import com.google.home.matter.standard.OnOffPluginUnitDevice
import java.lang.reflect.Proxy
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull

private const val ACCOUNT = "nix.home.account"
private const val STATUS = "nix.home.status"
private const val DETAILS = "nix.home.details"
private const val PERMISSION_REQUEST = 7

// One SDK client owns the grants and subscriptions for the active Google account.
private object NixHomeClient {
    private val mutex = Mutex()
    private var account: String? = null
    private var active: HomeClient? = null
    private val lights = listOf(OnOffLightDevice, DimmableLightDevice,
        ColorTemperatureLightDevice, ExtendedColorLightDevice)
    private val plugs = listOf(OnOffPluginUnitDevice)
    private val displays = listOf(BasicVideoPlayerDevice, CastingVideoPlayerDevice)

    suspend fun get(context: Context, email: String): HomeClient = mutex.withLock {
        if (account != email) {
            active?.shutdown()
            active = null
            account = email
        }
        active ?: Home.getClient(context.applicationContext,
            lazy { UserAccount.GoogleAccount(Account(email, "com.google")) },
            HomeConfig(coroutineContext = Dispatchers.IO,
                factoryRegistry = FactoryRegistry(types = lights + plugs + displays, traits = listOf(OnOff))))
            .also { active = it }
    }

    fun preparedFor(email: String): HomeClient? = active.takeIf { account == email }

    private suspend fun findOnOff(device: com.google.home.HomeDevice): OnOff? {
        val types = withTimeoutOrNull(1_500) { device.types().first() } ?: return null
        for (type in types) {
            val trait = type.trait(OnOff)
            if (trait != null) return trait
        }
        return null
    }

    suspend fun devices(context: Context, email: String): Map<String, Any> = withTimeout(20_000) {
        val client = get(context, email)
        val grant = client.hasPermissions().first { it != PermissionsState.PERMISSIONS_STATE_UNINITIALIZED }
        if (grant != PermissionsState.GRANTED) return@withTimeout mapOf("phase" to "permission")
        val homes = client.structures().list().associate { it.id to it.name }
        if (homes.isEmpty()) return@withTimeout mapOf("phase" to "permission")
        val rooms = client.rooms().list().associate { it.id to it.name }
        val devices = client.devices(enableMultipartDevices = true).list().sortedBy { it.name }.map { device ->
            val kind = when {
                device.has(OnOffLightDevice) || device.has(DimmableLightDevice) ||
                    device.has(ColorTemperatureLightDevice) || device.has(ExtendedColorLightDevice) -> "light"
                device.has(OnOffPluginUnitDevice) -> "plug"
                device.has(BasicVideoPlayerDevice) || device.has(CastingVideoPlayerDevice) -> "display"
                else -> "device"
            }
            val onOff = try { findOnOff(device) } catch (_: Exception) { null }
            val canToggle = onOff != null && (
                onOff.supports(OnOff.Command.On) ||
                onOff.supports(OnOff.Command.Off) ||
                onOff.supports(OnOff.Command.Toggle)
            )
            val isOn = if (onOff != null && onOff.supports(OnOff.Attribute.onOff)) onOff.onOff else null
            val entry = mutableMapOf<String, Any>(
                "id" to device.id.id,
                "name" to device.name,
                "kind" to kind,
                "room" to rooms[device.roomId].orEmpty(),
                "home" to homes[device.structureId].orEmpty(),
                "canToggle" to canToggle,
            )
            if (isOn != null) entry["isOn"] = isOn
            entry
        }
        mapOf("phase" to "devices", "devices" to devices)
    }

    suspend fun control(context: Context, email: String, deviceId: String, turnOn: Boolean): Map<String, Any> = withTimeout(20_000) {
        val client = get(context, email)
        val grant = client.hasPermissions().first { it != PermissionsState.PERMISSIONS_STATE_UNINITIALIZED }
        if (grant != PermissionsState.GRANTED) return@withTimeout mapOf("phase" to "permission")
        val target = client.devices(enableMultipartDevices = true).list().firstOrNull { it.id.id == deviceId }
            ?: return@withTimeout mapOf("phase" to "error", "error" to "Google Home [stage=home.control code=ERR_NOT_FOUND]: dispositivo não encontrado.")
        val onOff = findOnOff(target)
            ?: return@withTimeout mapOf("phase" to "error", "error" to "Google Home [stage=home.control code=ERR_UNSUPPORTED]: este dispositivo não suporta ligar/desligar.")
        val currentState = if (onOff.supports(OnOff.Attribute.onOff)) onOff.onOff else null
        when {
            turnOn && onOff.supports(OnOff.Command.On) -> onOff.on()
            !turnOn && onOff.supports(OnOff.Command.Off) -> onOff.off()
            onOff.supports(OnOff.Command.Toggle) -> {
                if (currentState == null) {
                    return@withTimeout mapOf("phase" to "error", "error" to "Google Home [stage=home.control code=ERR_STATE_UNKNOWN]: não foi possível ler o estado antes de alternar o dispositivo.")
                }
                if (currentState != turnOn) onOff.toggle()
            }
            else -> return@withTimeout mapOf("phase" to "error", "error" to "Google Home [stage=home.control code=ERR_COMMAND_UNSUPPORTED]: comando não suportado.")
        }
        val readBack = try {
            withTimeoutOrNull(4_000) {
                target.types().first { types ->
                    types.any { type ->
                        val trait = type.trait(OnOff)
                        trait != null && trait.supports(OnOff.Attribute.onOff) && trait.onOff == turnOn
                    }
                }
                turnOn
            } ?: findOnOff(target)?.takeIf { it.supports(OnOff.Attribute.onOff) }?.onOff
        } catch (_: Exception) {
            null
        }
        val listed = devices(context, email)
        if (listed["phase"] != "devices") return@withTimeout listed
        val response = listed.toMutableMap()
        response["controlledId"] = deviceId
        if (readBack != null) response["isOn"] = readBack
        response["verified"] = (readBack == turnOn)
        response
    }
}

private fun details(error: Exception): String = when (error) {
    is HomeException -> "${error.error.code} · ${error.error.message}"
    is TimeoutCancellationException -> "Google Home · timeout"
    else -> "${error.javaClass.simpleName} · ${error.message.orEmpty()}"
}

/** Owns the ActivityResult registration required by the Google Home consent UI. */
class NixHomeConsentActivity : ComponentActivity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val email = intent.getStringExtra(ACCOUNT)
        val client = email?.let(NixHomeClient::preparedFor)
        if (client == null) {
            setResult(RESULT_OK, Intent().putExtra(STATUS, "SESSION_UNAVAILABLE"))
            finish()
            return
        }
        try {
            client.registerActivityResultCallerForPermissions(this)
        } catch (failure: Exception) {
            setResult(RESULT_OK, Intent().putExtra(STATUS, "ERROR").putExtra(DETAILS, details(failure)))
            finish()
            return
        }
        lifecycleScope.launch {
            try {
                val result = client.requestPermissions(forcePermissionFlow = ForcePermissionFlow.FORCE_LAUNCH)
                setResult(RESULT_OK, Intent().putExtra(STATUS, result.status.name).putExtra(DETAILS, result.errorMessage))
            } catch (failure: CancellationException) {
                throw failure
            } catch (failure: Exception) {
                setResult(RESULT_OK, Intent().putExtra(STATUS, "ERROR").putExtra(DETAILS, details(failure)))
            }
            finish()
        }
    }
}

class NixGoogleHome : Fragment() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var owner: Activity? = null
    private var callback: ((Map<String, Any>) -> Unit)? = null
    private var closed = false
    private var lastReqId = ""
    private var pendingGrantReqId = ""
    private var email = ""

    private fun launch(request: Map<*, *>) {
        if (closed) return
        val activity = owner ?: return
        val reqId = (request["reqId"] as? String).orEmpty()
        if (reqId.isNotEmpty() && reqId == lastReqId) return
        if (reqId.isNotEmpty()) lastReqId = reqId
        email = request["email"] as? String ?: return
        if (email.isEmpty()) return
        if (Build.VERSION.SDK_INT < 29) {
            send(withReqId(mapOf("phase" to "unsupported"), reqId))
            return
        }
        val action = (request["action"] as? String)
            ?: if (request["grant"] == true) "grant" else "list"
        when (action) {
            "control" -> {
                val deviceId = (request["deviceId"] as? String).orEmpty()
                val turnOn = request["turnOn"] == true
                if (deviceId.isEmpty()) {
                    send(withReqId(mapOf("phase" to "error", "error" to "Google Home [stage=home.control code=ERR_INVALID_ID]: dispositivo inválido."), reqId))
                    return
                }
                scope.launch {
                    try {
                        send(withReqId(NixHomeClient.control(activity, email, deviceId, turnOn), reqId))
                    } catch (failure: CancellationException) {
                        throw failure
                    } catch (failure: Exception) {
                        send(withReqId(mapOf("phase" to "error", "error" to details(failure)), reqId))
                    }
                }
            }
            "grant" -> {
                pendingGrantReqId = reqId
                scope.launch {
                    try {
                        NixHomeClient.get(activity, email)
                        if (closed || activity.isFinishing || activity.isDestroyed) return@launch
                        if (!isAdded) {
                            val fm = activity.fragmentManager
                            val tx = fm.beginTransaction()
                            val stale = fm.findFragmentByTag("nix-google-home")
                            if (stale != null && stale !== this@NixGoogleHome) tx.remove(stale)
                            tx.add(this@NixGoogleHome, "nix-google-home").commitNowAllowingStateLoss()
                        }
                        startActivityForResult(Intent(activity, NixHomeConsentActivity::class.java).putExtra(ACCOUNT, email), PERMISSION_REQUEST)
                    } catch (failure: CancellationException) {
                        throw failure
                    } catch (failure: Exception) {
                        send(withReqId(mapOf("phase" to "error", "error" to details(failure)), reqId))
                    }
                }
            }
            else -> loadDevices(activity, reqId)
        }
    }

    private fun loadDevices(activity: Activity, reqId: String) {
        scope.launch {
            try {
                send(withReqId(NixHomeClient.devices(activity, email), reqId))
            } catch (failure: TimeoutCancellationException) {
                send(withReqId(mapOf("phase" to "error", "error" to details(failure)), reqId))
            } catch (failure: CancellationException) {
                throw failure
            } catch (failure: Exception) {
                send(withReqId(mapOf("phase" to "error", "error" to details(failure)), reqId))
            }
        }
    }

    override fun onActivityResult(request: Int, result: Int, data: Intent?) {
        super.onActivityResult(request, result, data)
        val activity = owner ?: return
        if (closed || request != PERMISSION_REQUEST) return
        val reqId = pendingGrantReqId
        pendingGrantReqId = ""
        val status = data?.getStringExtra(STATUS)
        when {
            result != Activity.RESULT_OK || status == PermissionsResultStatus.CANCELLED.name -> send(withReqId(mapOf("phase" to "permission"), reqId))
            status == PermissionsResultStatus.SUCCESS.name -> loadDevices(activity, reqId)
            else -> send(withReqId(mapOf("phase" to "error", "error" to "$status · ${data?.getStringExtra(DETAILS).orEmpty()}"), reqId))
        }
    }

    private fun withReqId(payload: Map<String, Any>, reqId: String): Map<String, Any> {
        if (reqId.isEmpty()) return payload
        val next = payload.toMutableMap()
        next["reqId"] = reqId
        return next
    }

    private fun send(value: Map<String, Any>) { if (!closed) callback?.invoke(value) }

    private fun close() {
        if (closed) return
        closed = true
        scope.cancel()
        callback = null
        if (isAdded && owner?.isDestroyed == false) fragmentManager?.beginTransaction()?.remove(this)?.commitAllowingStateLoss()
        owner = null
    }

    override fun onDestroy() {
        close()
        super.onDestroy()
    }

    companion object {
        @JvmStatic fun registerComponent(owner: Activity) {
            val host = owner.findViewById<FrameLayout>(android.R.id.content)?.getChildAt(0) ?: return
            if (host.javaClass.name != "com.longbridge.nsh.NshView") return
            val loader = host.javaClass.classLoader
            val factory = loader.loadClass("com.longbridge.nsh.NshComponent\$Factory")
            val component = loader.loadClass("com.longbridge.nsh.NshComponent")
            val provider = Proxy.newProxyInstance(loader, arrayOf(factory)) { proxy, method, args ->
                if (method.name != "create") return@newProxyInstance proxyMethod(proxy, method.name, args)
                val view = View(owner)
                val bridge = NixGoogleHome()
                val context = args[0]
                val emit = context.javaClass.getMethod("emit", String::class.java, Any::class.java)
                bridge.owner = owner
                bridge.callback = { value -> emit.invoke(context, "result", value) }
                Proxy.newProxyInstance(loader, arrayOf(component)) { p, m, a ->
                    when (m.name) {
                        "view" -> view
                        "setProp" -> {
                            val request = a[1] as? Map<*, *>
                            if (a[0] == "request" && request != null) view.post { bridge.launch(request) }
                            null
                        }
                        "destroy" -> { bridge.close(); null }
                        else -> proxyMethod(p, m.name, a)
                    }
                }
            }
            host.javaClass.getMethod("registerComponent", String::class.java, factory)
                .invoke(host, "nix.GoogleHome", provider)
        }

        private fun proxyMethod(proxy: Any, name: String, args: Array<out Any?>?): Any? = when (name) {
            "hashCode" -> System.identityHashCode(proxy)
            "equals" -> proxy === args?.get(0)
            "toString" -> "NixGoogleHome"
            else -> null
        }
    }
}
