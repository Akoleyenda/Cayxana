package az.cayxana.app;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import androidx.activity.OnBackPressedCallback;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.Collections;
import java.util.UUID;

import android.app.Activity;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.*;
import android.text.InputType;
import android.view.*;
import android.view.inputmethod.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONObject;

public final class MainActivity extends BridgeActivity {
    private static final int INK=0xff1a101a, CARD=0xff372331, TEXT=0xfffff3ed, DIM=0xffdfc4d1, GOLD=0xffffbd65;
    private static final String DEMO="https://demo.invalid/";
    private final Handler ui=new Handler(Looper.getMainLooper());
    private LinearLayout root, bar;
    private FrameLayout area;
    private WebView web;
    private EditText addr;
    private TextView status, detail, toggle, forward;
    private ProgressBar progress;
    private String probe, demo;
    private boolean frames;
    private int beforeSeek;
    private String pending="", result="";
    private long deadline;
    private boolean resumed, ready, busy, local;
    private long version;
    private final Runnable tick=()->read("status");

    private int dp(int v){return Math.round(v*getResources().getDisplayMetrics().density);}
    private GradientDrawable shape(int color,int radius){
        GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(dp(radius));return g;
    }
    private LinearLayout row(boolean vertical){
        LinearLayout v=new LinearLayout(this);v.setOrientation(vertical?LinearLayout.VERTICAL:LinearLayout.HORIZONTAL);
        v.setGravity(Gravity.CENTER_VERTICAL);return v;
    }
    private TextView label(String t,int size,int color,boolean bold){
        TextView v=new TextView(this);v.setText(t);v.setTextSize(size);v.setTextColor(color);
        if(bold)v.setTypeface(Typeface.DEFAULT_BOLD);return v;
    }
    private TextView button(String t,boolean bright,View.OnClickListener listener){
        TextView v=label(t,15,bright?INK:TEXT,true);
        v.setGravity(Gravity.CENTER);v.setPadding(dp(10),dp(8),dp(10),dp(8));v.setMinHeight(dp(46));
        v.setBackground(shape(bright?GOLD:CARD,16));v.setOnClickListener(listener);v.setFocusable(true);
        v.setAccessibilityDelegate(new View.AccessibilityDelegate(){
            @Override public void onInitializeAccessibilityNodeInfo(View host,android.view.accessibility.AccessibilityNodeInfo info){
                super.onInitializeAccessibilityNodeInfo(host,info);info.setClassName(Button.class.getName());
            }
        });
        return v;
    }
    private void add(LinearLayout l,View v,int width,int height,float weight,int gap){
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(width,height,weight);
        if(l.getOrientation()==LinearLayout.VERTICAL)p.topMargin=dp(gap);else p.leftMargin=dp(gap);
        l.addView(v,p);
    }
    private String asset(String name){
        try(InputStream in=getAssets().open("cinema/"+name);ByteArrayOutputStream b=new ByteArrayOutputStream()){
            byte[] data=new byte[4096];int n;while((n=in.read(data))!=-1)b.write(data,0,n);
            return new String(b.toByteArray(),StandardCharsets.UTF_8);
        }catch(IOException e){throw new IllegalStateException(e);}
    }
    @Override public void onCreate(Bundle state){
        registerPlugin(CinemaBridge.class);
        super.onCreate(state);
        if(getBridge()==null)return;
        shell=getBridge().getWebView();
        ViewGroup parent=(ViewGroup)shell.getParent();
        int index=parent.indexOfChild(shell);
        ViewGroup.LayoutParams params=shell.getLayoutParams();
        parent.removeView(shell);
        probe=asset("probe.js");demo=asset("demo.html");
        root=row(true);root.setBackgroundColor(INK);parent.addView(root,index,params);
        toolbar=row(false);toolbar.setPadding(dp(10),dp(8),dp(10),dp(8));
        add(root,toolbar,-1,-2,0,0);
        TextView back=button("‹",false,v->back());back.setTextSize(25);back.setContentDescription("Geri");
        add(toolbar,back,dp(44),-2,0,0);
        addr=new EditText(this);addr.setSingleLine();addr.setTextSize(15);addr.setTextColor(TEXT);addr.setHintTextColor(DIM);
        addr.setHint("Film linkini yapışdır");addr.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        addr.setPadding(dp(12),0,dp(8),0);addr.setBackground(shape(CARD,16));addr.setSelectAllOnFocus(true);
        addr.setImeOptions(EditorInfo.IME_ACTION_GO|EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        addr.setOnEditorActionListener((v,a,e)->{if(a==EditorInfo.IME_ACTION_GO || (e!=null && e.getKeyCode()==KeyEvent.KEYCODE_ENTER && e.getAction()==KeyEvent.ACTION_DOWN)){open();return true;}return false;});
        add(toolbar,addr,0,dp(48),1,7);
        add(toolbar,button("Aç",true,v->open()),dp(52),-2,0,7);
        progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);progress.setVisibility(View.INVISIBLE);add(root,progress,-1,dp(3),0,0);
        area=new FrameLayout(this);add(root,area,-1,0,1,0);
        bar=row(true);bar.setPadding(dp(14),dp(9),dp(14),dp(12));add(root,bar,-1,-2,0,0);
        status=label("",16,GOLD,true);detail=label("",13,DIM,false);
        add(bar,status,-1,-2,0,0);add(bar,detail,-1,-2,0,3);
        LinearLayout tools=row(false);add(bar,tools,-1,-2,0,9);
        toggle=button("Başlat",true,v->read("toggle"));forward=button("+5 san",false,v->read("forward"));
        add(tools,toggle,0,-2,1,0);add(tools,forward,-2,-2,0,6);add(tools,button("Ana səhifə",false,v->home()),-2,-2,0,6);
        add(root,shell,-1,0,1,0);
        finishMovie();
        getOnBackPressedDispatcher().addCallback(this,pickerBack);
    }
    private static final String ORIGIN="https://cayxana-beta.vercel.app";
    private WebView shell;
    private LinearLayout toolbar;
    private boolean picking,selected,fitted,host;
    private String roomId="", chosen="";
    private int duration;
    private final OnBackPressedCallback pickerBack=new OnBackPressedCallback(false){
        @Override public void handleOnBackPressed(){back();}
    };
    private boolean trusted(){
        return shell!=null && String.valueOf(shell.getUrl()).startsWith(ORIGIN+"/");
    }
    // Register before the first page load. The film WebView has no native bridge.
    @CapacitorPlugin(name="CinemaBridge")
    public static class CinemaBridge extends Plugin {
        @Override public void load(){
            if(Build.VERSION.SDK_INT<26 || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))return;
            MainActivity app=(MainActivity)getActivity();
            if(Build.VERSION.SDK_INT>=29)WebViewCompat.addWebMessageListener(getBridge().getWebView(),"CayCast",
                Collections.singleton(ORIGIN),(v,msg,origin,main,reply)->{
                    if(!main||v!=app.shell||!app.trusted())return;
                    if("start".equals(msg.getData()))app.requestCast();
                    if("stop".equals(msg.getData()))app.endCast();
                });
            WebViewCompat.addWebMessageListener(getBridge().getWebView(),"CayCinema",Collections.singleton(ORIGIN),(v,msg,origin,main,reply)->{
                if(!main || v!=app.shell || !app.trusted())return;
                try {app.command(new JSONObject(msg.getData()));} catch(Exception ignored){}
            });
        }
    }
    private static final int CAST_AUDIO=6314, CAST_SCREEN=6315;
    private boolean casting, asking, playerReady, focusedMovie;
    private String castRoom="";
    private int generation;
    private HandlerThread encoder;
    private Handler worker;
    private final Runnable grab=this::copyPlayer;
    private boolean playable(){
        return host&&trusted()&&web!=null&&ready&&playerReady&&!picking&&fitted&&focusedMovie&&!roomId.isEmpty()
            && (local||!publicPage(web.getUrl()).isEmpty());
    }
    private void notifyCast(String kind,String value){
        if(trusted())shell.evaluateJavascript("window.cxCastEvent?.("+JSONObject.quote(roomId)+",'"+kind+"','"+value+"')",null);
    }
    private void requestCast(){
        if(Build.VERSION.SDK_INT<29||asking||casting)return;
        if(!playable()){notifyCast("notready","");return;}
        asking=true;castRoom=roomId;
        new android.app.AlertDialog.Builder(this).setTitle("Yayımı başlat?")
            .setMessage("Pleyerdə görünənlər və Çayxananın media səsi otaqdakılara ötürüləcək. Yalnız paylaşmağa icazən olan videonu göstər. Başqa tətbiqə keçəndə yayım dayanacaq.")
            .setNegativeButton("Ləğv et",(d,w)->endCast()).setOnCancelListener(d->endCast())
            .setPositiveButton("Davam et",(d,w)->{
                if(!asking)return;
                if(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)!=android.content.pm.PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO},CAST_AUDIO);
                else projectionDialog();
            }).show();
    }
    private void projectionDialog(){
        if(!asking||!castRoom.equals(roomId))return;
        try{
            android.media.projection.MediaProjectionManager mgr=getSystemService(android.media.projection.MediaProjectionManager.class);
            startActivityForResult(mgr.createScreenCaptureIntent(),CAST_SCREEN);
        }catch(RuntimeException e){endCast();}
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] results){
        if(code!=CAST_AUDIO){super.onRequestPermissionsResult(code,names,results);return;}
        if(results.length>0&&results[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)projectionDialog();
        else endCast();
    }
    @Override public void onActivityResult(int code,int result,Intent data){
        if(code!=CAST_SCREEN){super.onActivityResult(code,result,data);return;}
        if(!asking||result!=RESULT_OK||data==null||!castRoom.equals(roomId)||!playable()){endCast();return;}
        int token=++generation;
        CinemaAudio.pending=(kind,payload)->{
            if(token!=generation)return;
            if("stop".equals(kind)){endCast();return;}
            if("start".equals(kind)){
                asking=false;casting=true;
                encoder=new HandlerThread("cinema-picture");encoder.start();worker=new Handler(encoder.getLooper());
                ui.postDelayed(grab,120);
            }
            if(casting)notifyCast(kind,payload);
        };
        try{startForegroundService(new Intent(this,CinemaAudio.class).putExtra("grant",data));}
        catch(RuntimeException e){endCast();}
    }
    private void endCast(){
        if(!asking&&!casting)return;
        generation++;asking=casting=false;castRoom="";
        ui.removeCallbacks(grab);
        CinemaAudio.pending=null;
        stopService(new Intent(this,CinemaAudio.class));
        if(encoder!=null){encoder.quitSafely();encoder=null;worker=null;}
        notifyCast("stop","");
    }
    private void copyPlayer(){
        if(!casting)return;
        if(!resumed||!playable()||!castRoom.equals(roomId)||!web.isShown()){endCast();return;}
        int[] xy=new int[2];web.getLocationInWindow(xy);
        int w=web.getWidth(),h=web.getHeight(),token=generation;
        if(w<40||h<40){endCast();return;}
        Rect clip=new Rect(xy[0],xy[1],xy[0]+w,xy[1]+h);
        float scale=Math.min(1f,Math.min(720f/w,420f/h));
        Bitmap frame=Bitmap.createBitmap(Math.round(w*scale),Math.round(h*scale),Bitmap.Config.ARGB_8888);
        long start=SystemClock.elapsedRealtime();
        try{
            PixelCopy.request(getWindow(),clip,frame,result->{
                String output=null;
                if(result==PixelCopy.SUCCESS){
                    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                    if(frame.compress(Bitmap.CompressFormat.JPEG,76,bytes))
                        output=android.util.Base64.encodeToString(bytes.toByteArray(),android.util.Base64.NO_WRAP);
                }
                frame.recycle();
                String jpeg=output;
                ui.post(()->{
                    if(!casting||generation!=token)return;
                    if(jpeg==null||!playable()||!resumed){endCast();return;}
                    int[] pos=new int[2];web.getLocationInWindow(pos);
                    if(pos[0]==xy[0]&&pos[1]==xy[1]&&w==web.getWidth()&&h==web.getHeight())notifyCast("video",jpeg);
                    ui.postDelayed(grab,Math.max(1,50-(SystemClock.elapsedRealtime()-start)));
                });
            },worker);
        }catch(RuntimeException e){frame.recycle();endCast();}
    }

    private void finishMovie(){
        endCast();
        pickerBack.setEnabled(false);roomId="";chosen="";picking=selected=fitted=false;
        dispose();toolbar.setVisibility(View.GONE);bar.setVisibility(View.GONE);
        area.setVisibility(View.GONE);progress.setVisibility(View.GONE);shell.setVisibility(View.VISIBLE);shell.requestFocus();
    }
    private void compact(boolean small){
        pickerBack.setEnabled(picking);area.setVisibility(View.VISIBLE);
        toolbar.setVisibility(picking?View.VISIBLE:View.GONE);
        if(!picking)bar.setVisibility(View.GONE);
        shell.setVisibility(picking?View.GONE:View.VISIBLE);
        area.setLayoutParams(new LinearLayout.LayoutParams(-1,0,picking?1f:small?0.42f:0.9f));
    }
    private static String publicPage(String u){
        if(u==null)return "";
        String clean=u.split("[?#]",2)[0];
        if(clean.matches("https://(www[.])?(filmmakinesi[.]to/film|hdfilmcehennemi[.]is)/[a-zA-Z0-9_-]{1,200}/?"))return clean;
        return "";
    }
    private void command(JSONObject o) throws Exception {
        switch(o.optString("type")){
            case "browse":
                if(!roomId.isEmpty())return;
                picking=true;selected=false;chosen="";home();compact(false);break;
            case "close":finishMovie();break;
            case "join":{
                endCast();
                String page=o.getString("page");
                if(!page.equals("demo")&&(page.isEmpty()||!page.equals(publicPage(page))))return;
                boolean reuse=selected && page.equals(chosen) && web!=null;
                picking=selected=false;fitted=false;roomId=o.getString("rid");host=o.optBoolean("host");duration=o.optInt("dur");
                if(!reuse)show(page.equals("demo")?DEMO:page,page.equals("demo"));
                compact(false);break;
            }
            case "role":host=o.optBoolean("host");if(!host)endCast();break;
            case "expand":focusedMovie=false;endCast();compact(false);fitted=true;runVideo("unfit");break;
            case "fit":compact(true);fitted=true;runVideo("fit");break;
            case "control":
                if(web==null||roomId.isEmpty())return;
                if(o.optBoolean("toggle")){runVideo("toggle");return;}
                double at=o.optDouble("at",-1);
                if(at>=0&&at<=86400)runVideo("sync:"+at+":"+(o.optBoolean("paused")?"1":"0"));
                break;
        }
    }
    private void runVideo(String cmd){
        if(web==null||!ready)return;
        String fn=frames?"(window.__cxTrial2 || "+probe+")":probe;
        WebView current=web;
        long epoch=version;
        web.evaluateJavascript(fn+"("+JSONObject.quote(cmd)+")",value->{
            if(cmd.equals("fit")&&current==web&&version==epoch){
                try{focusedMovie=new JSONObject(value).optBoolean("focused");}
                catch(Exception ignored){focusedMovie=false;}
            }
        });
    }
    private void report(JSONObject j,String state) throws Exception {
        if(!trusted())return;
        int d=j.optInt("duration",0);
        double t=j.optDouble("time",0);
        if(!Double.isFinite(t)||t<0||t>86400||d<0||d>86400)return;
        JSONObject obj=new JSONObject();
        if(picking&&state.equals("playing")&&d>0){
            chosen=local?"demo":publicPage(web.getUrl());
            if(chosen.isEmpty()||(!local&&d<60)){
                status.setText("Film səhifəsi gözlənilir");
                detail.setText("FilmMakinesi və ya HDFilmCehennemi film səhifəsində uzun videonu başlat.");
                return;
            }
            picking=false;selected=true;runVideo("pause");compact(true);
            obj.put("state","selected").put("page",chosen);
        }else if(!roomId.isEmpty()){
            if(!state.matches("playing|paused|buffer|ended|error|frame|none|protected"))return;
            playerReady=d>0&&Math.abs(duration-d)<=2&&state.matches("playing|paused|buffer|ended");
            if(!playerReady&&casting)endCast();
            obj.put("state",state).put("rid",roomId);
            if(!fitted&&d>0&&Math.abs(duration-d)<=2&&(host||state.equals("playing")||t>0)){
                fitted=true;compact(true);runVideo("fit");
            }
        }else return;
        obj.put("time",t).put("duration",d).put("seek",j.optBoolean("seek"));
        shell.evaluateJavascript("window.cxSample?.("+obj+")",null);
    }
    private void home(){
        dispose();addr.setText("");addr.clearFocus();root.setFocusableInTouchMode(true);root.requestFocus();
        progress.setVisibility(View.INVISIBLE);bar.setVisibility(View.GONE);
        ScrollView scroll=new ScrollView(this);area.addView(scroll);
        LinearLayout content=row(true);content.setPadding(dp(21),dp(22),dp(21),dp(22));scroll.addView(content);
        add(content,label("ÇAYXANA    /    KİNO",13,GOLD,true),-1,-2,0,0);
        add(content,label("Kino brauzeri",30,TEXT,true),-1,-2,0,9);
        add(content,label("Film səhifəsinin linkini yuxarıya yapışdır. Sayt açılanda videonu başlat.",17,DIM,false),-1,-2,0,10);
        add(content,button("Linki yapışdır və aç",true,v->paste()),-1,-2,0,22);
        add(content,button("Sınaq videosu  ·  Çərçivə  ·  20 san",false,v->show(DEMO,true)),-1,-2,0,10);
        add(content,label("Birlikdə necə baxaq?",18,TEXT,true),-1,-2,0,30);
        add(content,label("FilmMakinesi və ya HDFilmCehennemi linkini aç. Video başlayanda otağın giriş qaydasını seç.",15,DIM,false),-1,-2,0,9);
        add(content,label("Android 10 və daha yeni versiyada “Yayımı başlat” düyməsinə bas. Dostların saytdan qoşula bilər. Otaqda səhifə ünvanı və vaxt paylaşılır. Yayım zamanı dostlarının səsi səndə susdurulur.",14,DIM,false),-1,-2,0,18);
        add(content,label("Yalnız etibar etdiyin HTTPS linklərini aç. Şifrə və kart məlumatı daxil etmə.",13,DIM,false),-1,-2,0,12);
    }
    private void paste(){
        ClipboardManager c=getSystemService(ClipboardManager.class);ClipData clip=c.getPrimaryClip();
        if(clip==null||clip.getItemCount()==0||clip.getItemAt(0).getText()==null){addr.requestFocus();addr.setError("Əvvəl linki kopyala");return;}
        addr.setText(clip.getItemAt(0).getText().toString());open();
    }
    private static boolean allowed(String text){
        if(text==null || text.length()>8192)return false;
        try {
            URI u=new URI(text);
            return "https".equalsIgnoreCase(u.getScheme()) && u.getHost()!=null && u.getRawUserInfo()==null
                    && (u.getPort()==-1 || u.getPort()==443) && !u.getHost().equalsIgnoreCase("demo.invalid");
        }catch(Exception e){return false;}
    }
    private void open(){
        String u=addr.getText().toString().trim();
        if(!u.contains("://")&&u.contains("."))u="https://"+u;
        if(!allowed(u)){addr.requestFocus();addr.setError("Düzgün HTTPS linki yaz");return;}
        show(u,false);
    }
    private void show(String u,boolean isDemo){
        dispose();local=isDemo;
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(addr.getWindowToken(),0);
        addr.clearFocus();addr.setText(local?"":u);addr.setSelection(0);
        bar.setVisibility(View.VISIBLE);message("Səhifə açılır…","",false,false,false);
        web=new WebView(this);area.addView(web);web.setBackgroundColor(INK);web.requestFocus();
        WebSettings cfg=web.getSettings();cfg.setJavaScriptEnabled(true);cfg.setDomStorageEnabled(!local);
        cfg.setAllowFileAccess(false);cfg.setAllowContentAccess(false);cfg.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        cfg.setSafeBrowsingEnabled(true);cfg.setMediaPlaybackRequiresUserGesture(picking && !local);
        cfg.setSupportMultipleWindows(true);cfg.setJavaScriptCanOpenWindowsAutomatically(false);
        cfg.setGeolocationEnabled(false);cfg.setBlockNetworkLoads(local);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        frames=false;
        if(!local && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)){
            String script=asset("frames.js").replace("__CX_SESSION__",UUID.randomUUID().toString())+"("+probe+");";
            try{
                WebViewCompat.addDocumentStartJavaScript(web,script,Collections.singleton("*"));
                frames=true;
            }catch(RuntimeException ignored){ frames=false; }
        }
        web.setDownloadListener((a,b,c,d,e)->Toast.makeText(this,"Kino brauzeri fayl yükləmir",Toast.LENGTH_SHORT).show());
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onProgressChanged(WebView w,int n){
                if(w!=web)return;progress.setProgress(n);progress.setVisibility(n<100?View.VISIBLE:View.INVISIBLE);
            }
        });
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
                if(w!=web)return true;
                if(local)return r.isForMainFrame()||!"about".equals(r.getUrl().getScheme());
                if(!r.isForMainFrame())return !"https".equalsIgnoreCase(r.getUrl().getScheme());
                return !allowed(r.getUrl().toString());
            }
            @Override public void onPageStarted(WebView w,String url,Bitmap b){
                if(w!=web)return;reset();fitted=false;
                if(!local&&!addr.hasFocus()){addr.setText(url);addr.setSelection(0);}
                message("Səhifə açılır…","",false,false,false);
            }
            @Override public void onPageFinished(WebView w,String url){
                if(w!=web||(!local&&!allowed(w.getUrl())))return;
                ready=true;read("status");
            }
            @Override public void onReceivedError(WebView w,WebResourceRequest req,WebResourceError err){
                if(w==web&&req.isForMainFrame()){reset();message("Səhifə açılmadı","Linki və internet bağlantını yoxla.",false,false,false);}
            }
            @Override public boolean onRenderProcessGone(WebView w,RenderProcessGoneDetail d){
                if(w==web){if(picking)home();else finishMovie();Toast.makeText(MainActivity.this,"Səhifə bağlandı",Toast.LENGTH_SHORT).show();}return true;
            }
        });
        if(local)web.loadDataWithBaseURL(DEMO,demo,"text/html","UTF-8",null);
        else web.loadUrl(u);
    }
    private void message(String title,String desc,boolean enabled,boolean play,boolean seek){
        status.setText(title);detail.setText(desc);detail.setVisibility(desc.isEmpty()?View.GONE:View.VISIBLE);
        toggle.setText(play?"Dayandır":"Başlat");toggle.setEnabled(enabled);toggle.setAlpha(enabled?1f:0.45f);
        forward.setEnabled(seek);forward.setAlpha(seek?1f:0.45f);
    }
    private static String clock(int seconds){
        seconds=Math.max(0,seconds);return String.format(Locale.ROOT,"%02d:%02d",seconds/60,seconds%60);
    }
    private void read(String action){
        if(!resumed||web==null||!ready||busy)return;
        ui.removeCallbacks(tick);busy=true;long id=version;
        if(!action.equals("status")){
            pending=action.equals("forward")?"seek":toggle.getText().toString().equals("Dayandır")?"pause":"play";
            deadline=SystemClock.elapsedRealtime()+3000;
            result="Yoxlanılır…";
        }
        String fn=frames?"(window.__cxTrial2 || "+probe+")":probe;
        web.evaluateJavascript(fn+"("+JSONObject.quote(action)+")",raw->{
            if(id!=version)return;
            busy=false;
            try{
                JSONObject j=new JSONObject(raw);String state=j.optString("state");
                report(j,state);
                if(picking)switch(state){
                    case "playing": case "paused": case "buffer": case "ended":
                        boolean playing=state.equals("playing")||state.equals("buffer");
                        String title=state.equals("ended")?"Video bitdi":state.equals("buffer")?"Video yüklənir":playing?"Video oynayır":"Video dayanıb";
                        int duration=j.optInt("duration"), now=j.optInt("time");
                        if(!pending.isEmpty()){
                            boolean success=pending.equals("seek")?now>=beforeSeek+4 || (duration>0 && now>=duration-1 && now>beforeSeek)
                                :pending.equals("play")?state.equals("playing"):state.equals("paused");
                            if(success){
                                result=pending.equals("seek")?"İrəli keçdi":pending.equals("pause")?"Dayandı":"Başladı";
                                pending="";
                            }else if(SystemClock.elapsedRealtime()>deadline){
                                result="Əmr təsdiqlənmədi. Videoya toxun.";
                                pending="";
                            }
                        }
                        if(pending.isEmpty())beforeSeek=now;
                        String source=j.optBoolean("embedded")?"Çərçivə":"Səhifə";
                        String info=result.isEmpty()?(j.optBoolean("seek")?"İrəli keçmək olar":"İrəli keçid hazır deyil"):result;
                        message(title+"  ·  "+clock(now)+(duration>0?" / "+clock(duration):""),
                            source+"  ·  "+info,true,playing,j.optBoolean("seek"));break;
                    case "frame":message("Çərçivə tapıldı",frames?"Görünən video cavab vermir. Saytda Play bas.":"Çərçivə dəstəyi yoxdur. Android System WebView-i yenilə.",false,false,false);break;
                    case "protected":message("Qorunan video","İdarəetmə sınağı mövcud deyil.",false,false,false);break;
                    case "error":message("Video xətası","Saytdakı pleyeri yoxla.",false,false,false);break;
                    default:message("Video gözlənilir","Səhifədə videonu başlat.",false,false,false);
                }
            }catch(Exception e){message("Pleyerə giriş yoxdur","Bu səhifədə idarəetməni yoxlamaq mümkün olmadı.",false,false,false);}
            if(resumed)ui.postDelayed(tick,action.equals("status")?750:180);
        });
    }
    private void back(){if(picking){
            if(web!=null&&!local&&web.canGoBack())web.goBack();
            else {finishMovie();shell.evaluateJavascript("window.cxSample?.({state:'cancel'})",null);}
        }}
    private void reset(){endCast();focusedMovie=false;playerReady=false;pending="";result="";beforeSeek=0;ui.removeCallbacks(tick);ready=false;busy=false;version++;}
    private void dispose(){
        reset();WebView old=web;web=null;area.removeAllViews();if(old!=null)old.destroy();
    }
    @Override public void onResume(){super.onResume();resumed=true;if(web!=null){web.onResume();read("status");}}
    @Override public void onPause(){if(casting)endCast();resumed=false;ui.removeCallbacks(tick);if(web!=null)web.onPause();super.onPause();}
    @Override public void onDestroy(){if(area!=null)dispose();super.onDestroy();}
}
