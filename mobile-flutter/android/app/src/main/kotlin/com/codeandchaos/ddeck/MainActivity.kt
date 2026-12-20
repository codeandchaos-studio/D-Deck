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
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.media.ToneGenerator
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import android.provider.Settings
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

class MainActivity : FlutterActivity() {
  private val channelName = "com.codeandchaos.ddeck/native"
  private val pickAudioRequest = 2002
  private var methodChannel: MethodChannel? = null
  private var pendingAudioResult: MethodChannel.Result? = null
  private var dataChangeReceiver: BroadcastReceiver? = null
  private val mainHandler = Handler(Looper.getMainLooper())
  private var activePlayer: MediaPlayer? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val perm = Manifest.permission.POST_NOTIFICATIONS
      if (ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED) {
        ActivityCompat.requestPermissions(this, arrayOf(perm), 1001)
      }
    }

    dataChangeReceiver = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context?, intent: Intent?) {
        mainHandler.post {
          methodChannel?.invokeMethod("onDataChanged", null)
        }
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
      mainHandler.post {
        methodChannel?.invokeMethod("onQuickAdd", null)
      }
    }
  }

  override fun onResume() {
    super.onResume()
    DDeckWidgetProvider.updateAllWidgets(this)
    mainHandler.post {
      methodChannel?.invokeMethod("onDataChanged", null)
    }
  }

  override fun onPause() {
    super.onPause()
    DDeckDataStore.scheduleAllAlarms(this)
    DDeckWidgetProvider.updateAllWidgets(this)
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

  override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
    super.configureFlutterEngine(flutterEngine)
    val channel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, channelName)
    methodChannel = channel

    channel.setMethodCallHandler { call, result ->
      when (call.method) {
        "getAppVersion" -> {
          try {
            val info = packageManager.getPackageInfo(packageName, 0)
            result.success(info.versionName ?: "3.0.2")
          } catch (_: Exception) {
            result.success("3.0.2")
          }
        }
        "loadNativeDataJson" -> {
          val file = DDeckDataStore.resolveDataFiles(this).firstOrNull()
          if (file != null && file.exists()) {
            result.success(file.readText())
          } else {
            result.success(null)
          }
        }
        "syncDataAndAlarms" -> {
          val json = call.argument<String>("json") ?: "{}"
          val dataFile = File(filesDir, "d-deck-data.json")
          dataFile.parentFile?.mkdirs()
          dataFile.writeText(json)
          DDeckDataStore.saveSnapshotJson(this, json)
          syncAudioPrefsFromJson(json)
          DDeckWidgetProvider.updateAllWidgets(this)
          DDeckDataStore.scheduleAllAlarms(this)
          result.success(true)
        }
        "pickCustomAudio" -> {
          pendingAudioResult?.success(null)
          pendingAudioResult = result
          val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "audio/*"
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          }
          try {
            @Suppress("DEPRECATION")
            startActivityForResult(intent, pickAudioRequest)
          } catch (_: Exception) {
            pendingAudioResult = null
            result.success(null)
          }
        }
        "playChime" -> {
          val preset = call.argument<String>("preset") ?: "fluent"
          val volume = (call.argument<Int>("volume") ?: 90).coerceIn(0, 100)
          val customPath = call.argument<String>("customPath")
          playChimeAudio(preset, volume, customPath)
          result.success(true)
        }
        "clearCustomAudio" -> {
          val prefs = getSharedPreferences("ddeck_audio", Context.MODE_PRIVATE)
          prefs.edit().remove("customPath").remove("customName").apply()
          val f = File(filesDir, "custom_chime.audio")
          if (f.exists()) f.delete()
          result.success(true)
        }
        "pinWidget" -> {
          var ok = false
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val mgr = AppWidgetManager.getInstance(this)
            val comp = ComponentName(this, DDeckWidgetProvider::class.java)
            if (mgr.isRequestPinAppWidgetSupported) {
              ok = mgr.requestPinAppWidget(comp, null, null)
            }
          }
          result.success(ok)
        }
        "requestPermissions" -> {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val perm = Manifest.permission.POST_NOTIFICATIONS
            if (ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED) {
              ActivityCompat.requestPermissions(this, arrayOf(perm), 1001)
            }
          }
          var exactOk = true
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val alarmMgr = getSystemService(Context.ALARM_SERVICE) as? AlarmManager
            if (alarmMgr != null && !alarmMgr.canScheduleExactAlarms()) {
              exactOk = false
              try {
                startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                  data = Uri.parse("package:$packageName")
                })
              } catch (_: Exception) {
              }
            }
          }
          result.success(exactOk)
        }
        "downloadUpdateApk" -> {
          val url = call.argument<String>("url") ?: ""
          if (url.isEmpty()) {
            result.success(false)
          } else {
            downloadApk(url)
            result.success(true)
          }
        }
        "installDownloadedApk" -> {
          result.success(launchApkInstall())
        }
        "openUrl" -> {
          val url = call.argument<String>("url") ?: ""
          if (url.isNotEmpty()) {
            try {
              startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
            } catch (_: Exception) {
            }
          }
          result.success(true)
        }
        "consumeQuickAddExtra" -> {
          val flag = intent?.getBooleanExtra("quick_add", false) ?: false
          intent?.removeExtra("quick_add")
          result.success(flag)
        }
        else -> result.notImplemented()
      }
    }
  }

  private fun emitUpdate(
    stage: String,
    percent: Int = 0,
    downloadedMb: String = "0.0",
    totalMb: String = "0.0",
    message: String = ""
  ) {
    mainHandler.post {
      methodChannel?.invokeMethod(
        "onUpdateEvent",
        mapOf(
          "stage" to stage,
          "percent" to percent,
          "downloadedMb" to downloadedMb,
          "totalMb" to totalMb,
          "message" to message
        )
      )
    }
  }

  private fun launchApkInstall(): Boolean {
    val outFile = File(File(cacheDir, "updates"), "D-Deck-Update.apk")
    if (!outFile.exists() || outFile.length() < 50_000L) {
      emitUpdate("error", 0, "0.0", "0.0", "Downloaded APK not found. Tap Download Now again.")
      return false
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
      val mb = String.format(Locale.US, "%.1f", outFile.length() / 1048576.0)
      emitUpdate(
        "permission",
        100,
        mb,
        mb,
        "Allow 'Install unknown apps' for D-Deck in Settings, then tap Install Now."
      )
      try {
        startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
          data = Uri.parse("package:$packageName")
        })
      } catch (_: Exception) {
      }
      return false
    }

    return try {
      val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", outFile)
      startActivity(Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(uri, "application/vnd.android.package-archive")
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION
      })
      true
    } catch (e: Exception) {
      emitUpdate("error", 0, "0.0", "0.0", "Installer failed: ${e.message}")
      false
    }
  }

  private fun downloadApk(apkUrl: String) {
    Thread {
      try {
        val updatesDir = File(cacheDir, "updates")
        if (!updatesDir.exists()) updatesDir.mkdirs()
        val outFile = File(updatesDir, "D-Deck-Update.apk")
        if (outFile.exists()) outFile.delete()

        emitUpdate("downloading", 2, "0.0", "16.0", "")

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
          emitUpdate("error", 0, "0.0", "0.0", "Download failed (HTTP $status).")
          return@Thread
        }

        val totalBytes = conn.contentLengthLong.let { if (it > 0) it else 16_000_000L }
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
            emitUpdate("downloading", pct, dlMb, totalMb, "")
          }
        }
        output.flush()
        output.close()
        input.close()
        conn.disconnect()

        val finalMb = String.format(Locale.US, "%.1f", outFile.length() / 1048576.0)
        emitUpdate("ready", 100, finalMb, finalMb, "")
        launchApkInstall()
      } catch (e: Exception) {
        emitUpdate("error", 0, "0.0", "0.0", e.message ?: "APK download failed.")
      }
    }.start()
  }

  private fun syncAudioPrefsFromJson(rawJson: String) {
    try {
      val root = org.json.JSONObject(rawJson)
      val s = root.optJSONObject("settings") ?: return
      val prefs = getSharedPreferences("ddeck_audio", Context.MODE_PRIVATE)
      prefs.edit()
        .putBoolean("soundEnabled", s.optBoolean("soundEnabled", true))
        .putString("preset", s.optString("notificationSound", "fluent"))
        .putInt("volume", s.optInt("soundVolume", 90))
        .putString("customPath", s.optString("customSoundPath", ""))
        .putString("customName", s.optString("customSoundName", ""))
        .apply()
    } catch (_: Exception) {
    }
  }

  @Deprecated("Uses FlutterActivity result callback for zero-dependency audio picking")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    @Suppress("DEPRECATION")
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode == pickAudioRequest) {
      val res = pendingAudioResult
      pendingAudioResult = null
      val uri = data?.data
      if (resultCode != RESULT_OK || uri == null || res == null) {
        res?.success(null)
        return
      }
      try {
        var displayName = "Custom Chime"
        contentResolver.query(uri, null, null, null, null)?.use { cursor ->
          val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
          if (idx >= 0 && cursor.moveToFirst()) {
            displayName = cursor.getString(idx) ?: displayName
          }
        }
        val destFile = File(filesDir, "custom_chime.audio")
        contentResolver.openInputStream(uri)?.use { input ->
          FileOutputStream(destFile).use { output ->
            input.copyTo(output)
          }
        }
        getSharedPreferences("ddeck_audio", Context.MODE_PRIVATE).edit()
          .putString("customPath", destFile.absolutePath)
          .putString("customName", displayName)
          .putString("preset", "custom")
          .apply()
        res.success(mapOf("path" to destFile.absolutePath, "name" to displayName))
      } catch (_: Exception) {
        res.success(null)
      }
    }
  }

  private fun playChimeAudio(preset: String, volumePct: Int, customPath: String?) {
    try {
      activePlayer?.release()
      activePlayer = null
      val vol = (volumePct.coerceIn(0, 100) / 100f)

      if (preset == "custom") {
        val resolved = if (!customPath.isNullOrEmpty() && File(customPath).exists()) {
          File(customPath)
        } else {
          File(filesDir, "custom_chime.audio")
        }
        if (resolved.exists()) {
          activePlayer = MediaPlayer().apply {
            setDataSource(resolved.absolutePath)
            setVolume(vol, vol)
            setOnCompletionListener { mp -> mp.release() }
            prepare()
            start()
          }
          return
        }
      }

      val toneType = when (preset) {
        "crystal" -> ToneGenerator.TONE_PROP_BEEP2
        "pulse" -> ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD
        else -> ToneGenerator.TONE_PROP_ACK
      }
      if (preset == "crystal" || preset == "pulse") {
        val tg = ToneGenerator(AudioManager.STREAM_NOTIFICATION, volumePct.coerceIn(10, 100))
        tg.startTone(toneType, 320)
        mainHandler.postDelayed({ tg.release() }, 450)
      } else {
        val notifUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        RingtoneManager.getRingtone(applicationContext, notifUri)?.play()
      }
    } catch (_: Exception) {
    }
  }
}
