package com.superlooi.nsh;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.text.InputType;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.DisplayCutout;
import android.webkit.*;
import android.widget.EditText;
import android.widget.FrameLayout;
import java.io.*;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

/** A tela local não navega para a internet. Login, arquivos e agenda ficam no host. */
final class NixDuo extends WebView implements SensorEventListener {
    private static final String ORIGIN="https://appassets.androidplatform.net/duo/";
    private static final String KEY="nix.duo.nvidia.1";
    private final Activity owner;
    private final Object context;
    private final Method emit;
    private final SensorManager sensors;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Object requestLock=new Object();
    private final Object secretLock=new Object();
    private final Set<Long> cancelledIds=new HashSet<>();
    private HttpsURLConnection active;
    private long activeRequestId;
    private boolean closed, tracking, asking;
    private float last=-1;
    private volatile String photo="";
    private volatile long revision;

    static void registerComponent(Activity activity) {
        FrameLayout root=activity.findViewById(android.R.id.content);
        if(root==null||root.getChildCount()==0)return;
        View host=root.getChildAt(0);
        if(!host.getClass().getName().equals("com.longbridge.nsh.NshView"))return;
        try {
            ClassLoader loader=host.getClass().getClassLoader();
            Class<?> factory=Class.forName("com.longbridge.nsh.NshComponent$Factory",true,loader);
            Class<?> component=Class.forName("com.longbridge.nsh.NshComponent",true,loader);
            Object value=Proxy.newProxyInstance(loader,new Class<?>[]{factory},(proxy,m,args)->{
                if("create".equals(m.getName())){
                    NixDuo view=new NixDuo(activity,args[0]);
                    return Proxy.newProxyInstance(loader,new Class<?>[]{component},(p,method,a)->{
                        switch(method.getName()){
                            case "view":return view;
                            case "setProp":
                                if("shown".equals(a[0])){
                                    boolean show=Boolean.TRUE.equals(a[1]);
                                    if(!show)view.clearFocus();
                                    view.setHostVisibility(show);
                                }
                                if("nixTone".equals(a[0])&&a[1] instanceof String)view.nixTone=(String)a[1];
                                if("amberTone".equals(a[0])&&a[1] instanceof String)view.amberTone=(String)a[1];
                                if("photo".equals(a[0]))view.setPhoto(a[1] instanceof String?(String)a[1]:"");
                                if("packet".equals(a[0])&&a[1] instanceof String)view.deliver((String)a[1]);
                                return null;
                            case "destroy":view.dispose();return null;
                            case "hashCode":return System.identityHashCode(p);
                            case "equals":return p==a[0];
                            default:return "NixDuo";
                        }
                    });
                }
                if("hashCode".equals(m.getName()))return System.identityHashCode(proxy);
                if("equals".equals(m.getName()))return proxy==args[0];
                return "NixDuoFactory";
            });
            host.getClass().getMethod("registerComponent",String.class,factory).invoke(host,"nix.Duo",value);
        }catch(ReflectiveOperationException e){throw new IllegalStateException("nix_duo_register",e);}
    }
    private NixDuo(Activity a,Object ctx)throws NoSuchMethodException{
        super(a);
        owner=a;context=ctx;emit=ctx.getClass().getMethod("emit",String.class,Object.class);
        sensors=(SensorManager)a.getSystemService(Context.SENSOR_SERVICE);
        setBackgroundColor(NixDisplayMode.DARK_SURFACE_COLOR);
        setOverScrollMode(View.OVER_SCROLL_NEVER);
        setSoundEffectsEnabled(false);
        WebSettings settings=getSettings();
        settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView view,String url){viewProfile();lastInsets="";updateInsets();}
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){return true;}
            @Override public boolean shouldOverrideUrlLoading(WebView view,String url){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest r){
                String url=r.getUrl().toString();
                if(url.startsWith(ORIGIN)){
                    String path=url.substring(ORIGIN.length());
                    if(path.equals("profile.jpg?rev="+revision))return profileImage();
                    if(path.matches("index[.]html|amber[.]js|tokens[.]css|aparencia[.]css|luz[.]css|assets/Fredoka-(Regular|Bold)[.]ttf")){
                        String type=path.endsWith("js")?"text/javascript":path.endsWith("css")?"text/css":path.endsWith("ttf")?"font/ttf":"text/html";
                        try{
                            return new WebResourceResponse(type,"UTF-8",200,"OK",Collections.singletonMap("Content-Security-Policy",
                                "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; frame-src 'none'; base-uri 'none'; form-action 'none'"),a.getAssets().open("duo/"+path));
                        }catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
        });
        setWebChromeClient(new WebChromeClient());
        addJavascriptInterface(new Object(){
            @JavascriptInterface public void post(String json){
                if(json!=null&&json.length()<24000)NixDuo.this.post(()->handle(json));
            }
        },"NixMobile");
        loadUrl(ORIGIN+"index.html");
    }
    private void setPhoto(String value){
        if(value.equals(photo))return;
        photo=value;revision++;viewProfile();
    }
    private void viewProfile(){
        deliver("{\"type\":\"profile\",\"photo\":"+(!photo.isEmpty())+",\"revision\":"+revision+"}");
    }
    // A imagem é solicitada pelo WebView em uma thread de rede, sem cookies ou tokens.
    private WebResourceResponse profileImage(){
        HttpsURLConnection c=null;
        try{
            URL url=new URL(photo);
            if(!"https".equals(url.getProtocol())||!url.getHost().matches("lh[0-9]+[.]googleusercontent[.]com")
                ||url.getUserInfo()!=null||url.getPort()!=-1)throw new IOException();
            c=(HttpsURLConnection)url.openConnection();
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setReadTimeout(5500);c.setConnectTimeout(5500);
            if(c.getResponseCode()!=200)throw new IOException();
            String type=c.getContentType();
            if(type==null||!type.matches("image/(jpeg|png|webp)"))throw new IOException();
            ByteArrayOutputStream data=new ByteArrayOutputStream();
            try(InputStream in=c.getInputStream()){
                byte[] buf=new byte[8192];int n;
                while((n=in.read(buf))!=-1){if(data.size()+n>1048576)throw new IOException();data.write(buf,0,n);}
            }
            return new WebResourceResponse(type,null,200,"OK",Collections.singletonMap("Cache-Control","no-store"),
                new ByteArrayInputStream(data.toByteArray()));
        }catch(Exception ignored){
            return new WebResourceResponse("text/plain","UTF-8",404,"Unavailable",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
        }finally{if(c!=null)c.disconnect();}
    }
    private boolean hostShown=true;
    private void setHostVisibility(boolean show){
        if(closed)return;
        hostShown=show;
        // Mantém a camada GPU do WebView aquecida (View.INVISIBLE) para eliminar flash branco
        // e travadas ao voltar de subtelas, pausando o loop rAF em JS enquanto oculto.
        setVisibility(show?View.VISIBLE:View.INVISIBLE);
        deliver("{\"type\":\"hostHidden\",\"hidden\":"+(!show)+"}");
        if(show)post(this::updateInsets);
    }
    private String lastInsets="";
    private void updateInsets() {
        if (closed || !isAttachedToWindow() || !isShown()) return;
        WindowInsets in=getRootWindowInsets();
        if(in==null)return;
        int l=0,t=0,r=0,b=0;
        if(Build.VERSION.SDK_INT>=28){
            DisplayCutout cut=in.getDisplayCutout();
            if(cut!=null){
                l=cut.getSafeInsetLeft();r=cut.getSafeInsetRight();
                t=cut.getSafeInsetTop();b=cut.getSafeInsetBottom();
            }
        }
        if(Build.VERSION.SDK_INT>=30){
            android.graphics.Insets bars=in.getInsets(WindowInsets.Type.systemBars());
            l=Math.max(l,bars.left);t=Math.max(t,bars.top);r=Math.max(r,bars.right);b=Math.max(b,bars.bottom);
        }
        float dp=getResources().getDisplayMetrics().density;
        String next=Math.round(l/dp)+","+Math.round(t/dp)+","+Math.round(r/dp)+","+Math.round(b/dp);
        if(!next.equals(lastInsets)){
            lastInsets=next;
            evaluateJavascript("window.duoInsets && window.duoInsets("+next+")",null);
        }
    }
    @Override public WindowInsets onApplyWindowInsets(WindowInsets in){
        WindowInsets result=super.onApplyWindowInsets(in);
        post(this::updateInsets);
        return result;
    }
    @Override protected void onSizeChanged(int w,int h,int ow,int oh){
        super.onSizeChanged(w,h,ow,oh);
        post(this::updateInsets);
    }
    private void deliver(String json){
        if(closed||json==null||json.isEmpty())return;
        evaluateJavascript("if(window.duoReceive)window.duoReceive(JSON.parse("+JSONObject.quote(json)+"))",null);
    }
    private void notice(String type,String message){
        deliver("{\"type\":"+JSONObject.quote(type)+",\"message\":"+JSONObject.quote(message)+"}");
    }
    private void handle(String json){
        if(closed||!getUrlSafe())return;
        try{
            JSONObject data=new JSONObject(json);
            switch(data.optString("action")){
                case "ready":
                    deliver("{\"type\":\"hardware\",\"htp\":"+NixNora.supportsHtp(owner)+"}");
                    deliverAppInfo();
                    deliverNvidiaKeyStatus(null);
                    emit.invoke(context,"command",Collections.singletonMap("data",json));return;
                case "search":
                    owner.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://www.google.com/search?q="+Uri.encode(data.optString("text")))));return;
                case "minimize":owner.moveTaskToBack(true);return;
                case "sensor":steps(data.optBoolean("enable"));return;
                case "key":configureKey();return;
                case "saveKey":saveNvidiaKey(data.optString("token"));return;
                case "removeKey":removeNvidiaKey();return;
                case "useUltra":activateUltra();return;
                case "cancelUltra":cancelUltra(data.optLong("id"));return;
                case "ultra":
                    String tone="amber".equals(data.optString("agent"))?amberTone:nixTone;
                    worker.execute(()->ask(data,tone));return;
                default:emit.invoke(context,"command",Collections.singletonMap("data",json));
            }
        }catch(Exception e){notice("error","Não consegui abrir essa opção neste aparelho.");}
    }
    private boolean getUrlSafe(){return (ORIGIN+"index.html").equals(getUrl());}
    private void steps(boolean enable){
        if(sensors!=null)sensors.unregisterListener(this);
        tracking=false;last=-1;asking=false;
        if(enable){
            Sensor counter=sensors==null?null:sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
            if(counter==null){notice("error","Sem contador de passos. Você pode registrar manualmente.");return;}
            if(Build.VERSION.SDK_INT>=29&&owner.checkSelfPermission("android.permission.ACTIVITY_RECOGNITION")!=PackageManager.PERMISSION_GRANTED){
                asking=true;owner.requestPermissions(new String[]{"android.permission.ACTIVITY_RECOGNITION"},5738);return;
            }
            tracking=sensors.registerListener(this,counter,SensorManager.SENSOR_DELAY_NORMAL);
        }
        deliver("{\"type\":\"step\",\"active\":"+tracking+"}");
        if(enable&&!tracking)notice("error","Sensor indisponível. Use o registro manual.");
    }
    @Override public void onWindowFocusChanged(boolean focus){
        super.onWindowFocusChanged(focus);
        if(closed)return;
        if(focus)post(this::updateInsets);
        if(focus&&asking){
            asking=false;
            if(Build.VERSION.SDK_INT<29||owner.checkSelfPermission("android.permission.ACTIVITY_RECOGNITION")==PackageManager.PERMISSION_GRANTED)steps(true);
            else notice("error","Permissão não concedida. Registro manual disponível.");
        }
    }
    @Override protected void onWindowVisibilityChanged(int visibility){
        super.onWindowVisibilityChanged(visibility);
        if(!closed&&tracking&&visibility!=View.VISIBLE)steps(false);
    }
    @Override public void onSensorChanged(SensorEvent e){
        if(!tracking||closed)return;
        float current=e.values[0];
        int delta=last<0?0:Math.max(0,(int)(current-last));last=current;
        if(delta>0)deliver("{\"type\":\"step\",\"active\":true,\"delta\":"+delta+"}");
    }
    @Override public void onAccuracyChanged(Sensor sensor,int accuracy){}

    private SecretKey key(boolean regenerateOnInvalid)throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(ks.containsAlias(KEY)){
            try{
                SecretKey existing=(SecretKey)ks.getKey(KEY,null);
                if(existing!=null)return existing;
            }catch(Exception ex){
                if(!regenerateOnInvalid)throw ex;
            }
            if(regenerateOnInvalid){
                try{ks.deleteEntry(KEY);}catch(Exception ignored){}
            }else{
                throw new java.security.UnrecoverableKeyException("Chave indisponível no Android Keystore");
            }
        }
        KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return gen.generateKey();
    }
    private void writeSecretToken(String token)throws Exception{
        synchronized(secretLock){
            android.content.SharedPreferences prefs=owner.getSharedPreferences("duo-secrets",0);
            Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
            try{
                c.init(Cipher.ENCRYPT_MODE,key(true));
            }catch(java.security.GeneralSecurityException ex){
                try{KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);ks.deleteEntry(KEY);}catch(Exception ignored){}
                c.init(Cipher.ENCRYPT_MODE,key(true));
            }
            String ivB64=Base64.encodeToString(c.getIV(),Base64.NO_WRAP);
            String ctB64=Base64.encodeToString(c.doFinal(token.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
            if(!prefs.edit().putString("payload",ivB64+":"+ctB64).remove("iv").remove("token").commit())throw new IOException();
        }
    }
    private String readSecretToken()throws Exception{
        synchronized(secretLock){
            android.content.SharedPreferences prefs=owner.getSharedPreferences("duo-secrets",0);
            String payload=prefs.getString("payload",null);
            String ivB64, ctB64;
            if(payload!=null&&payload.indexOf(':')>0){
                int sep=payload.indexOf(':');
                ivB64=payload.substring(0,sep);
                ctB64=payload.substring(sep+1);
            }else{
                ivB64=prefs.getString("iv","");
                ctB64=prefs.getString("token","");
            }
            if(ivB64==null||ivB64.isEmpty()||ctB64==null||ctB64.isEmpty())throw new IllegalStateException();
            Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Base64.decode(ivB64,Base64.NO_WRAP)));
            return new String(c.doFinal(Base64.decode(ctB64,Base64.NO_WRAP)),StandardCharsets.UTF_8);
        }
    }
    private void deliverAppInfo(){
        try{
            PackageInfo info=owner.getPackageManager().getPackageInfo(owner.getPackageName(),0);
            long code=Build.VERSION.SDK_INT>=28?info.getLongVersionCode():info.versionCode;
            String ver=info.versionName!=null?info.versionName:"";
            deliver("{\"type\":\"appInfo\",\"versionName\":"+JSONObject.quote(ver)+",\"versionCode\":"+code+"}");
        }catch(Exception ignored){}
    }
    private boolean hasNvidiaKey(){
        synchronized(secretLock){
            android.content.SharedPreferences prefs=owner.getSharedPreferences("duo-secrets",0);
            String payload=prefs.getString("payload",null);
            if(payload!=null){
                int sep=payload.indexOf(':');
                if(sep>0&&sep<payload.length()-1)return true;
            }
            String iv=prefs.getString("iv","");
            String tk=prefs.getString("token","");
            return iv!=null&&!iv.isEmpty()&&tk!=null&&!tk.isEmpty();
        }
    }
    private void deliverNvidiaKeyStatus(String message){
        boolean configured=hasNvidiaKey();
        StringBuilder sb=new StringBuilder("{\"type\":\"nvidiaKey\",\"configured\":").append(configured);
        if(message!=null&&!message.isEmpty())sb.append(",\"message\":").append(JSONObject.quote(message));
        deliver(sb.append("}").toString());
    }
    private void saveNvidiaKey(String rawToken){
        String token=rawToken==null?"":rawToken.trim();
        try{
            if(!token.matches("[A-Za-z0-9._-]{20,512}"))throw new IllegalArgumentException();
            writeSecretToken(token);
            deliver("{\"type\":\"nvidiaKey\",\"configured\":true,\"saved\":true,\"message\":\"Chave da NVIDIA protegida no cofre deste aparelho.\"}");
        }catch(Exception error){
            deliver("{\"type\":\"nvidiaKey\",\"configured\":"+hasNvidiaKey()+",\"saved\":false,\"message\":\"Formato inválido ou falha ao proteger a chave. Confira o token da NVIDIA.\"}");
        }
    }
    private void removeNvidiaKey(){
        boolean cleared;
        synchronized(secretLock){
            android.content.SharedPreferences prefs=owner.getSharedPreferences("duo-secrets",0);
            cleared=prefs.edit().clear().commit();
        }
        if(cleared){
            deliver("{\"type\":\"ultraOff\",\"configured\":false,\"message\":\"Chave removida. Modo local ativo.\"}");
        }else{
            notice("error","Não consegui remover a chave neste aparelho.");
        }
    }
    private void activateUltra(){
        if(hasNvidiaKey()){
            deliver("{\"type\":\"ultraReady\",\"configured\":true,\"message\":\"Nemotron 3 Ultra ativo. A próxima mensagem usa a nuvem NVIDIA.\"}");
        }else{
            deliverNvidiaKeyStatus("Cadastre sua chave da NVIDIA abaixo para usar o modo Ultra.");
        }
    }
    private void disconnectAsync(HttpsURLConnection conn){
        if(conn==null)return;
        Thread t=new Thread(()->{try{conn.disconnect();}catch(Exception ignored){}},"duo-abort");
        t.setDaemon(true);
        t.start();
    }
    private void cancelUltra(long id){
        HttpsURLConnection toAbort=null;
        synchronized(requestLock){
            if(id>0){
                if(cancelledIds.size()>64)cancelledIds.clear();
                cancelledIds.add(id);
            }
            if(active!=null&&(id<=0||activeRequestId==id)){
                toAbort=active;
                active=null;
                activeRequestId=0;
            }
        }
        disconnectAsync(toAbort);
    }
    private void configureKey(){
        EditText field=new EditText(owner);
        field.setSingleLine(true); field.setTextSize(16);
        field.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        field.setHint(hasNvidiaKey()?"Chave já salva":"Chave da API NVIDIA");
        if(Build.VERSION.SDK_INT>=26)field.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        new AlertDialog.Builder(owner).setTitle("NVIDIA Nemotron 3 Ultra")
            .setMessage("Ao usar Ultra, a mensagem e as últimas três trocas desta conversa vão para a NVIDIA. Evite dados sensíveis. Sua chave fica protegida neste aparelho. A cota da sua conta se aplica.")
            .setView(field).setNegativeButton("Cancelar",null)
            .setNeutralButton("Remover",(d,w)->removeNvidiaKey())
            .setPositiveButton("Usar Ultra",(d,w)->{
                String token=field.getText().toString().trim();field.setText("");
                try{
                    if(!token.isEmpty()){
                        if(!token.matches("[A-Za-z0-9._-]{20,512}"))throw new IllegalArgumentException();
                        writeSecretToken(token);
                    }
                    if(!hasNvidiaKey())throw new IllegalArgumentException();
                    deliver("{\"type\":\"ultraReady\",\"configured\":true,\"message\":\"Ultra selecionado. A próxima mensagem testa a conexão.\"}");
                }catch(Exception error){notice("error","Confira a chave da NVIDIA. Não consegui ativar o Ultra.");}
            }).show();
    }
    // O tom vem do catálogo nativo. Mantém a escolha feita no envio até o fim da requisição.
    private String nixTone="",amberTone="";
    private void ask(JSONObject data,String tone){
        String result="";boolean error=true;boolean cancelled=false;
        long id=data.optLong("id");
        HttpsURLConnection localConn=null;
        synchronized(requestLock){
            if(closed||cancelledIds.contains(id)){
                cancelledIds.remove(id);
                String packet="{\"type\":\"answer\",\"id\":"+id+",\"error\":true,\"cancelled\":true,\"text\":\"Resposta cancelada.\"}";
                post(()->deliver(packet));
                return;
            }
            activeRequestId=id;
        }
        try{
            String token=readSecretToken();
            String system="amber".equals(data.optString("agent"))?
                "Você é Amber, companhia para planejar hábitos, atividade física e tarefas. Responda em português. Não diagnostique nem prescreva. Use apenas dados fornecidos pela pessoa.":
                "Você é NIX, parceiro de conversas e pesquisa em português. Diga quando não souber. Não alegue ter consultado a internet nem invente fontes.";
            JSONArray messages=new JSONArray().put(new JSONObject().put("role","system").put("content",system+" "+tone));
            JSONArray history=data.optJSONArray("history");
            if(history!=null)for(int i=Math.max(0,history.length()-6);i<history.length();i++){
                JSONObject m=history.getJSONObject(i);
                if(m.optString("role").matches("user|assistant"))messages.put(new JSONObject().put("role",m.getString("role")).put("content",m.getString("content")));
            }
            messages.put(new JSONObject().put("role","user").put("content",data.getString("text")));
            JSONObject body=new JSONObject().put("model","nvidia/nemotron-3-ultra-550b-a55b").put("messages",messages)
                .put("stream",false).put("max_tokens",1200).put("chat_template_kwargs",new JSONObject().put("enable_thinking",false));
            localConn=(HttpsURLConnection)new URL("https://integrate.api.nvidia.com/v1/chat/completions").openConnection();
            synchronized(requestLock){
                if(closed||cancelledIds.contains(id)||activeRequestId!=id){
                    cancelled=true;
                    result="Resposta cancelada.";
                    throw new InterruptedIOException("cancelled");
                }
                active=localConn;
            }
            localConn.setInstanceFollowRedirects(false);localConn.setConnectTimeout(12000);localConn.setReadTimeout(90000);
            localConn.setRequestMethod("POST");localConn.setDoOutput(true);localConn.setRequestProperty("Authorization","Bearer "+token);
            localConn.setRequestProperty("Content-Type","application/json");
            try(OutputStream out=localConn.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}
            int status=localConn.getResponseCode();
            if(status!=200)result="NVIDIA · HTTP "+status+(status==429?" · Cota ou limite atingido.":status==401||status==403?" · Confira a chave e a permissão do modelo.":" · Tente novamente mais tarde.");
            else{
                StringBuilder buf=new StringBuilder();
                try(BufferedReader in=new BufferedReader(new InputStreamReader(localConn.getInputStream(),StandardCharsets.UTF_8))){
                    char[] part=new char[4096];int n;while((n=in.read(part))!=-1){if(buf.length()>1000000)throw new IOException();buf.append(part,0,n);}
                }
                result=new JSONObject(buf.toString()).getJSONArray("choices").getJSONObject(0).getJSONObject("message").getString("content").trim();
                if(result.isEmpty()||"null".equals(result))throw new IOException();
                synchronized(requestLock){
                    if(cancelledIds.contains(id)||activeRequestId!=id){cancelled=true;result="Resposta cancelada.";}
                    else error=false;
                }
            }
        }catch(java.security.GeneralSecurityException|IllegalStateException ex){result="Abra Inteligência e cadastre a chave da NVIDIA novamente.";}
        catch(Exception ex){
            boolean wasCancelled;
            synchronized(requestLock){wasCancelled=cancelled||cancelledIds.contains(id)||activeRequestId!=id;}
            if(wasCancelled){cancelled=true;result="Resposta cancelada.";}
            else result="A conexão com a NVIDIA não foi concluída. Confira a internet e tente novamente.";
        }
        finally{
            synchronized(requestLock){
                if(active==localConn)active=null;
                if(activeRequestId==id)activeRequestId=0;
                cancelledIds.remove(id);
            }
            if(localConn!=null)try{localConn.disconnect();}catch(Exception ignored){}
        }
        String packet="{\"type\":\"answer\",\"id\":"+id+",\"error\":"+error+",\"cancelled\":"+cancelled+",\"text\":"+JSONObject.quote(result)+"}";
        post(()->deliver(packet));
    }
    private void dispose(){
        closed=true;if(sensors!=null)sensors.unregisterListener(this);
        HttpsURLConnection toAbort;
        synchronized(requestLock){toAbort=active;active=null;activeRequestId=0;cancelledIds.clear();}
        disconnectAsync(toAbort);
        worker.shutdownNow();removeJavascriptInterface("NixMobile");stopLoading();destroy();
    }
}
