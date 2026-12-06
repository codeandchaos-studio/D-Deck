package com.codeandchaos.ddeck

import android.Manifest
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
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
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : TauriActivity() {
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
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.setBackgroundColor(Color.parseColor("#0C0D11"))
    webView.addJavascriptInterface(DDeckAndroidBridge(this, webView), "DDeckAndroid")
    findViewById<View>(android.R.id.content)?.let { ViewCompat.requestApplyInsets(it) }
  }

  override fun onPause() {
    super.onPause()
    DDeckWidgetProvider.updateAllWidgets(this)
  }

  override fun onResume() {
    super.onResume()
    DDeckWidgetProvider.updateAllWidgets(this)
  }
}

class DDeckAndroidBridge(
  private val context: Context,
  private val webView: WebView
) {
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
  fun downloadAndInstallApk(apkUrl: String) {
    Thread {
      try {
        val updatesDir = File(context.cacheDir, "updates")
        if (!updatesDir.exists()) updatesDir.mkdirs()
        val outFile = File(updatesDir, "D-Deck-Update.apk")
        if (outFile.exists()) outFile.delete()

        var urlStr = apkUrl
        var conn: HttpURLConnection
        var redirects = 0
        while (true) {
          val url = URL(urlStr)
          conn = url.openConnection() as HttpURLConnection
          conn.instanceFollowRedirects = false
          conn.setRequestProperty("User-Agent", "D-Deck-Android-Updater")
          conn.connect()
          val code = conn.responseCode
          if (code in 300..399 && redirects < 8) {
            val loc = conn.getHeaderField("Location")
            conn.disconnect()
            if (loc.isNullOrEmpty()) break
            urlStr = loc
            redirects++
          } else {
            break
          }
        }

        val input = conn.inputStream
        val output = FileOutputStream(outFile)
        val buffer = ByteArray(16384)
        var bytesRead: Int
        while (input.read(buffer).also { bytesRead = it } != -1) {
          output.write(buffer, 0, bytesRead)
        }
        output.flush()
        output.close()
        input.close()
        conn.disconnect()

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
      } catch (_: Exception) {
        try {
          val browserIntent = Intent(Intent.ACTION_VIEW, Uri.parse(apkUrl)).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
          }
          context.startActivity(browserIntent)
        } catch (_: Exception) {
        }
      }
    }.start()
  }
}
