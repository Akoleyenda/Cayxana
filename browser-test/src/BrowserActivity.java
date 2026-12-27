package az.cayxana.browsertrial2;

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

public final class BrowserActivity extends Activity {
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
        try(InputStream in=getAssets().open(name);ByteArrayOutputStream b=new ByteArrayOutputStream()){
            byte[] data=new byte[4096];int n;while((n=in.read(data))!=-1)b.write(data,0,n);
            return new String(b.toByteArray(),StandardCharsets.UTF_8);
        }catch(IOException e){throw new IllegalStateException(e);}
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        probe=asset("probe.js");demo=asset("demo.html");
        root=row(true);root.setBackgroundColor(INK);setContentView(root);
        root.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;
        });
        LinearLayout toolbar=row(false);toolbar.setPadding(dp(10),dp(8),dp(10),dp(8));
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
        home();
    }
    private void home(){
        dispose();addr.setText("");addr.clearFocus();root.setFocusableInTouchMode(true);root.requestFocus();
        progress.setVisibility(View.INVISIBLE);bar.setVisibility(View.GONE);
        ScrollView scroll=new ScrollView(this);area.addView(scroll);
        LinearLayout content=row(true);content.setPadding(dp(21),dp(22),dp(21),dp(22));scroll.addView(content);
        add(content,label("ÇAYXANA    /    SINAQ 2",13,GOLD,true),-1,-2,0,0);
        add(content,label("Kino brauzeri",30,TEXT,true),-1,-2,0,9);
        add(content,label("Film səhifəsinin linkini yuxarıya yapışdır. Sayt açılanda videonu başlat.",17,DIM,false),-1,-2,0,10);
        add(content,button("Linki yapışdır və aç",true,v->paste()),-1,-2,0,22);
        add(content,button("Sınaq videosu  ·  Çərçivə  ·  20 san",false,v->show(DEMO,true)),-1,-2,0,10);
        add(content,label("Nəyi yoxlayırıq?",18,TEXT,true),-1,-2,0,30);
        add(content,label("Video tanınsa, aşağıda keçən vaxt görünəcək. Dayandır və +5 san düymələrini sına.",15,DIM,false),-1,-2,0,9);
        add(content,label("Bu versiya yalnız sənin telefonunda işləyir. Otağa qoşulmur və başqa istifadəçilərə məlumat göndərmir.",14,DIM,false),-1,-2,0,18);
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
        cfg.setSafeBrowsingEnabled(true);cfg.setMediaPlaybackRequiresUserGesture(true);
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
        web.setDownloadListener((a,b,c,d,e)->Toast.makeText(this,"Sınaq brauzeri fayl yükləmir",Toast.LENGTH_SHORT).show());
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
                if(w!=web)return;reset();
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
                if(w==web){home();Toast.makeText(BrowserActivity.this,"Səhifə bağlandı",Toast.LENGTH_SHORT).show();}return true;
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
                switch(state){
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
                        String info=result.isEmpty()?(j.optBoolean("seek")?"İdarəetməni sına":"İrəli keçid hazır deyil"):result;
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
    private void back(){if(web==null)finish();else if(!local&&web.canGoBack())web.goBack();else home();}
    @Override public void onBackPressed(){back();}
    private void reset(){pending="";result="";beforeSeek=0;ui.removeCallbacks(tick);ready=false;busy=false;version++;}
    private void dispose(){
        reset();WebView old=web;web=null;area.removeAllViews();if(old!=null)old.destroy();
    }
    @Override protected void onResume(){super.onResume();resumed=true;if(web!=null){web.onResume();read("status");}}
    @Override protected void onPause(){resumed=false;ui.removeCallbacks(tick);if(web!=null)web.onPause();super.onPause();}
    @Override protected void onDestroy(){dispose();super.onDestroy();}
}
