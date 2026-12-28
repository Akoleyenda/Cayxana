package az.cayxana.app;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.media.*;
import android.media.projection.*;
import android.os.*;
import android.util.Base64;
import androidx.annotation.RequiresApi;

// MediaProjection authorizes playback audio only. We never create a display
// mirror. MainActivity captures the film rectangle in its own window.
@RequiresApi(29)
public final class CinemaAudio extends Service {
    interface Listener { void event(String kind,String data); }
    static Listener pending;
    private Listener listener;
    private MediaProjection projection;
    private AudioRecord recorder;
    private volatile boolean stopped;
    private final Handler main=new Handler(Looper.getMainLooper());

    @Override public IBinder onBind(Intent i){return null;}
    @Override public int onStartCommand(Intent i,int flags,int id){
        if(i==null||pending==null||"stop".equals(i.getAction())){stopSelf();return START_NOT_STICKY;}
        listener=pending;
        try{
            String channel="cinema-live";
            getSystemService(NotificationManager.class).createNotificationChannel(
                new NotificationChannel(channel,"Kino yayımı",NotificationManager.IMPORTANCE_LOW));
            PendingIntent end=PendingIntent.getService(this,89,new Intent(this,CinemaAudio.class).setAction("stop"),
                PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
            Notification n=new Notification.Builder(this,channel).setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle("Çayxana · Kino yayımı").setContentText("Pleyer otaqda paylaşılır")
                .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause,"Yayımı bitir",end).build())
                .setOngoing(true).build();
            startForeground(821,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
            Intent grant=i.getParcelableExtra("grant");
            projection=getSystemService(MediaProjectionManager.class).getMediaProjection(Activity.RESULT_OK,grant);
            projection.registerCallback(new MediaProjection.Callback(){
                @Override public void onStop(){stopSelf();}
            },main);
            AudioPlaybackCaptureConfiguration capture=new AudioPlaybackCaptureConfiguration.Builder(projection)
                .addMatchingUid(android.os.Process.myUid()).addMatchingUsage(AudioAttributes.USAGE_MEDIA).build();
            AudioFormat format=new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(48000).setChannelMask(AudioFormat.CHANNEL_IN_MONO).build();
            int min=AudioRecord.getMinBufferSize(48000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
            recorder=new AudioRecord.Builder().setAudioFormat(format).setBufferSizeInBytes(Math.max(19200,min*2))
                .setAudioPlaybackCaptureConfig(capture).build();
            recorder.startRecording();
            if(recorder.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)throw new IllegalStateException();
            listener.event("start","");
            new Thread(this::sound,"cinema-sound").start();
        }catch(RuntimeException e){stopSelf();}
        return START_NOT_STICKY;
    }
    private void sound(){
        byte[] buf=new byte[3840];
        try{
            while(!stopped){
                int n=recorder.read(buf,0,buf.length);
                if(n<=0)break;
                String pcm=Base64.encodeToString(buf,0,n,Base64.NO_WRAP);
                long stamp=SystemClock.elapsedRealtime();
                main.post(()->{if(!stopped&&listener==pending&&SystemClock.elapsedRealtime()-stamp<180)listener.event("audio",pcm);});
            }
        }catch(RuntimeException ignored){}
        if(!stopped)main.post(this::stopSelf);
    }
    @Override public void onDestroy(){
        stopped=true;
        if(recorder!=null){try{recorder.stop();}catch(RuntimeException ignored){}recorder.release();}
        if(projection!=null)projection.stop();
        if(listener!=null&&listener==pending)listener.event("stop","");
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
