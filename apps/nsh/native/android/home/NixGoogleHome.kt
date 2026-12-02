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
import com.google.home.matter.standard.OnOffLightDevice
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
                factoryRegistry = FactoryRegistry(types = lights + displays)))
            .also { active = it }
    }

    fun preparedFor(email: String): HomeClient? = active.takeIf { account == email }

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
                device.has(BasicVideoPlayerDevice) || device.has(CastingVideoPlayerDevice) -> "display"
                else -> "device"
            }
            mapOf("id" to device.id.id, "name" to device.name, "kind" to kind,
                "room" to rooms[device.roomId].orEmpty(), "home" to homes[device.structureId].orEmpty())
        }
        mapOf("phase" to "devices", "devices" to devices)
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
    private var started = false
    private var email = ""

    private fun launch(request: Map<*, *>) {
        if (started || closed) return
        val activity = owner ?: return
        email = request["email"] as? String ?: return
        started = true
        if (Build.VERSION.SDK_INT < 29) {
            send(mapOf("phase" to "unsupported"))
            return
        }
        if (request["grant"] != true) { loadDevices(activity); return }
        scope.launch {
            try {
                NixHomeClient.get(activity, email)
                if (closed) return@launch
                activity.fragmentManager.beginTransaction().add(this@NixGoogleHome, "nix-google-home").commitNowAllowingStateLoss()
                startActivityForResult(Intent(activity, NixHomeConsentActivity::class.java).putExtra(ACCOUNT, email), PERMISSION_REQUEST)
            } catch (failure: CancellationException) {
                throw failure
            } catch (failure: Exception) {
                send(mapOf("phase" to "error", "error" to details(failure)))
            }
        }
    }

    private fun loadDevices(activity: Activity) {
        scope.launch {
            try {
                send(NixHomeClient.devices(activity, email))
            } catch (failure: TimeoutCancellationException) {
                send(mapOf("phase" to "error", "error" to details(failure)))
            } catch (failure: CancellationException) {
                throw failure
            } catch (failure: Exception) {
                send(mapOf("phase" to "error", "error" to details(failure)))
            }
        }
    }

    override fun onActivityResult(request: Int, result: Int, data: Intent?) {
        super.onActivityResult(request, result, data)
        val activity = owner ?: return
        if (closed || request != PERMISSION_REQUEST) return
        val status = data?.getStringExtra(STATUS)
        when {
            result != Activity.RESULT_OK || status == PermissionsResultStatus.CANCELLED.name -> send(mapOf("phase" to "permission"))
            status == PermissionsResultStatus.SUCCESS.name -> loadDevices(activity)
            else -> send(mapOf("phase" to "error", "error" to "$status · ${data?.getStringExtra(DETAILS).orEmpty()}"))
        }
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
