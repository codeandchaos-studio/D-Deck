package com.codeandchaos.ddeck

import android.Manifest
import android.app.AlarmManager
import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

class MainActivity : TauriActivity() {
  private var attachedWebView: WebView? = null
  private var dataChangeReceiver: BroadcastReceiver? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    window.decorView.setBackgroundColor(Color.parseColor("#0C0D11"))
    WindowCompat.getInsetsController(window, window.decorView)?.apply {
      isAppearanceLightStatusBars = false
      isAppearanceLightNavigationBars = false
    }

    val contentView = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(contentView) { view, windowInsets ->
      val bars = windowInsets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
      )
      val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
      val bottomPad = maxOf(bars.bottom, ime.bottom)
      view.setPadding(bars.left, bars.top, bars.right, bottomPad)
      view.setBackgroundColor(Color.parseColor("#0C0D11"))
      windowInsets
    }
    ViewCompat.requestApplyInsets(contentView)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val perm = Manifest.permission.POST_NOTIFICATIONS
      if (ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED) {
        ActivityCompat.requestPermissions(this, arrayOf(perm), 1001)
      }
    }

    dataChangeReceiver = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context?, intent: Intent?) {
        notifyWebViewEvent("ddeck:android-data-updated", "{}")
      }
    }
    val filter = IntentFilter(DDeckDataStore.ACTION_DATA_CHANGED)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      registerReceiver(dataChangeReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
    } else {
      @Suppress("DEPRECATION")
      registerReceiver(dataChangeReceiver, filter)
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    if (intent.getBooleanExtra("quick_add", false)) {
      notifyWebViewEvent("ddeck:quick-capture", "{}")
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    attachedWebView = webView
    webView.setBackgroundColor(Color.parseColor("#0C0D11"))
    webView.addJavascriptInterface(DDeckAndroidBridge(this, webView), "DDeckAndroid")
    findViewById<View>(android.R.id.content)?.let { ViewCompat.requestApplyInsets(it) }

    if (intent?.getBooleanExtra("quick_add", false) == true) {
      webView.postDelayed({ notifyWebViewEvent("ddeck:quick-capture", "{}") }, 450)
    }
  }

  override fun onPause() {
    super.onPause()
    DDeckDataStore.scheduleAllAlarms(this)
    DDeckWidgetProvider.updateAllWidgets(this)
  }

  override fun onResume() {
    super.onResume()
    DDeckWidgetProvider.updateAllWidgets(this)
    notifyWebViewEvent("ddeck:android-data-updated", "{}")
  }

  override fun onDestroy() {
    super.onDestroy()
    dataChangeReceiver?.let {
      try {
        unregisterReceiver(it)
      } catch (_: Exception) {
      }
    }
  }

  private fun notifyWebViewEvent(eventName: String, jsonDetail: String) {
    val wv = attachedWebView ?: return
    wv.post {
      val js = "window.dispatchEvent(new CustomEvent('$eventName', { detail: $jsonDetail }));"
      wv.evaluateJavascript(js, null)
    }
  }
}

class DDeckAndroidBridge(
  private val context: Context,
  private val webView: WebView
) {
  private fun emitUpdateStatus(
    stage: String,
    percent: Int = 0,
    downloadedMb: String = "0.0",
    totalMb: String = "0.0",
    message: String = ""
  ) {
    val payload = JSONObject().apply {
      put("stage", stage)
      put("percent", percent)
      put("downloadedMb", downloadedMb)
      put("totalMb", totalMb)
      put("message", message)
    }
    webView.post {
      val js = "window.dispatchEvent(new CustomEvent('ddeck:android-update', { detail: ${payload} }));"
      webView.evaluateJavascript(js, null)
    }
  }

  @JavascriptInterface
  fun syncWidgetAndAlarms(snapshotJson: String) {
    DDeckDataStore.saveSnapshotJson(context, snapshotJson)
    DDeckWidgetProvider.updateAllWidgets(context)
    DDeckDataStore.scheduleAllAlarms(context)
  }

  @JavascriptInterface
  fun requestExactAlarmAndInstallPermissions(): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
      if (alarmManager != null && !alarmManager.canScheduleExactAlarms()) {
        try {
          val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
            data = Uri.parse("package:${context.packageName}")
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
          }
          context.startActivity(intent)
          return false
        } catch (_: Exception) {
        }
      }
    }
    return true
  }

  @JavascriptInterface
  fun pinWidget(): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = AppWidgetManager.getInstance(context)
      val provider = ComponentName(context, DDeckWidgetProvider::class.java)
      if (manager.isRequestPinAppWidgetSupported) {
        return manager.requestPinAppWidget(provider, null, null)
      }
    }
    return false
  }

  @JavascriptInterface
  fun installDownloadedApk(): Boolean {
    val updatesDir = File(context.cacheDir, "updates")
    val outFile = File(updatesDir, "D-Deck-Update.apk")
    if (!outFile.exists() || outFile.length() < 50_000L) {
      emitUpdateStatus("error", 0, "0.0", "0.0", "Downloaded APK not found. Please tap Download Now again.")
      return false
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      if (!context.packageManager.canRequestPackageInstalls()) {
        emitUpdateStatus(
          "permission",
          100,
          String.format(Locale.US, "%.1f", outFile.length() / 1048576.0),
          String.format(Locale.US, "%.1f", outFile.length() / 1048576.0),
          "Allow 'Install unknown apps' for D-Deck in Android Settings, then tap Install Now."
        )
        try {
          val settingsIntent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
            data = Uri.parse("package:${context.packageName}")
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
          }
          context.startActivity(settingsIntent)
        } catch (_: Exception) {
        }
        return false
      }
    }

    return try {
      val uri: Uri = FileProvider.getUriForFile(
        context,
        "${context.packageName}.fileprovider",
        outFile
      )
      val installIntent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(uri, "application/vnd.android.package-archive")
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION
      }
      context.startActivity(installIntent)
      true
    } catch (e: Exception) {
      emitUpdateStatus("error", 0, "0.0", "0.0", "Unable to open Android installer: ${e.message}")
      false
    }
  }

  @JavascriptInterface
  fun downloadAndInstallApk(apkUrl: String) {
    Thread {
      try {
        val updatesDir = File(context.cacheDir, "updates")
        if (!updatesDir.exists()) updatesDir.mkdirs()
        val outFile = File(updatesDir, "D-Deck-Update.apk")
        if (outFile.exists()) outFile.delete()

        emitUpdateStatus("downloading", 2, "0.0", "9.0", "")

        var urlStr = apkUrl
        var conn: HttpURLConnection
        var redirects = 0
        while (true) {
          val url = URL(urlStr)
          conn = url.openConnection() as HttpURLConnection
          conn.instanceFollowRedirects = false
          conn.connectTimeout = 20000
          conn.readTimeout = 30000
          conn.setRequestProperty("User-Agent", "D-Deck-Android-Updater")
          conn.connect()
          val code = conn.responseCode
          if (code in 300..399 && redirects < 8) {
            val loc = conn.getHeaderField("Location")
            conn.disconnect()
            if (loc.isNullOrEmpty()) break
            urlStr = URL(url, loc).toString()
            redirects++
          } else {
            break
          }
        }

        val status = conn.responseCode
        if (status !in 200..299) {
          conn.disconnect()
          emitUpdateStatus("error", 0, "0.0", "0.0", "Server returned HTTP $status while downloading APK.")
          return@Thread
        }

        val totalBytes = conn.contentLengthLong.let { if (it > 0) it else 9_000_000L }
        val totalMb = String.format(Locale.US, "%.1f", totalBytes / 1048576.0)
        val input = conn.inputStream
        val output = FileOutputStream(outFile)
        val buffer = ByteArray(16384)
        var bytesRead: Int
        var downloaded = 0L
        var lastPct = -1

        while (input.read(buffer).also { bytesRead = it } != -1) {
          output.write(buffer, 0, bytesRead)
          downloaded += bytesRead
          val pct = minOf(99, ((downloaded * 100L) / totalBytes).toInt())
          if (pct != lastPct) {
            lastPct = pct
            val dlMb = String.format(Locale.US, "%.1f", downloaded / 1048576.0)
            emitUpdateStatus("downloading", pct, dlMb, totalMb, "")
          }
        }
        output.flush()
        output.close()
        input.close()
        conn.disconnect()

        val finalMb = String.format(Locale.US, "%.1f", outFile.length() / 1048576.0)
        emitUpdateStatus("ready", 100, finalMb, finalMb, "")
        installDownloadedApk()
      } catch (e: Exception) {
        emitUpdateStatus("error", 0, "0.0", "0.0", e.message ?: "APK download failed.")
      }
    }.start()
  }
}
