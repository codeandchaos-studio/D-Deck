package com.codeandchaos.ddeck

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat

class DDeckAlarmReceiver : BroadcastReceiver() {
    companion object {
        const val CHANNEL_ID = "ddeck_reminders"
        const val ACTION_ALARM_FIRE = "com.codeandchaos.ddeck.ALARM_FIRE"
        const val ACTION_DONE_TASK = "com.codeandchaos.ddeck.ALARM_DONE_TASK"
        const val ACTION_SNOZE_TASK = "com.codeandchaos.ddeck.ALARM_SNOOZE_TASK"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        val notificationManager =
            context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        when (action) {
            Intent.ACTION_BOOT_COMPLETED -> {
                DDeckDataStore.scheduleAllAlarms(context)
                DDeckWidgetProvider.updateAllWidgets(context)
            }

            ACTION_DONE_TASK -> {
                val taskId = intent.getStringExtra("taskId") ?: return
                val notifId = intent.getIntExtra("notifId", taskId.hashCode())
                notificationManager.cancel(notifId)
                DDeckDataStore.toggleTaskCompleted(context, taskId, forceComplete = true)
            }

            ACTION_SNOZE_TASK -> {
                val taskId = intent.getStringExtra("taskId") ?: return
                val mins = intent.getIntExtra("snoozeMinutes", 10)
                val notifId = intent.getIntExtra("notifId", taskId.hashCode())
                notificationManager.cancel(notifId)
                DDeckDataStore.snoozeTask(context, taskId, mins)
            }

            ACTION_ALARM_FIRE -> {
                val taskId = intent.getStringExtra("taskId") ?: return
                val title = intent.getStringExtra("title") ?: "D-Deck Reminder"
                val dueTime = intent.getStringExtra("dueTime") ?: ""
                val snoozeMinutes = intent.getIntExtra("snoozeMinutes", 10)
                val notifId = (taskId.hashCode() and 0x0FFFFFFF)

                ensureChannel(notificationManager)

                val openIntent = Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                }
                val contentPending = PendingIntent.getActivity(
                    context,
                    notifId,
                    openIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )

                val doneIntent = Intent(context, DDeckAlarmReceiver::class.java).apply {
                    this.action = ACTION_DONE_TASK
                    putExtra("taskId", taskId)
                    putExtra("notifId", notifId)
                }
                val donePending = PendingIntent.getBroadcast(
                    context,
                    notifId + 1,
                    doneIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )

                val snoozeIntent = Intent(context, DDeckAlarmReceiver::class.java).apply {
                    this.action = ACTION_SNOZE_TASK
                    putExtra("taskId", taskId)
                    putExtra("snoozeMinutes", snoozeMinutes)
                    putExtra("notifId", notifId)
                }
                val snoozePending = PendingIntent.getBroadcast(
                    context,
                    notifId + 2,
                    snoozeIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )

                val subtitle = if (dueTime.isNotEmpty()) {
                    "Scheduled for $dueTime"
                } else {
                    "Tap Done or +${snoozeMinutes}m Snooze"
                }

                val notification = NotificationCompat.Builder(context, CHANNEL_ID)
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(title)
                    .setContentText(subtitle)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setCategory(NotificationCompat.CATEGORY_REMINDER)
                    .setAutoCancel(true)
                    .setContentIntent(contentPending)
                    .addAction(0, "Mark Done", donePending)
                    .addAction(0, "+${snoozeMinutes}m Snooze", snoozePending)
                    .build()

                try {
                    notificationManager.notify(notifId, notification)
                } catch (_: SecurityException) {
                }
            }
        }
    }

    private fun ensureChannel(manager: NotificationManager) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val existing = manager.getNotificationChannel(CHANNEL_ID)
            if (existing == null) {
                val ch = NotificationChannel(
                    CHANNEL_ID,
                    "D-Deck Reminders",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Scheduled task alarms and snooze alerts"
                    enableVibration(true)
                }
                manager.createNotificationChannel(ch)
            }
        }
    }
}
