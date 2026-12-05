package com.codeandchaos.ddeck

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.io.File

class DDeckWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId)
        }
    }

    companion object {
        fun updateAllWidgets(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val component = ComponentName(context, DDeckWidgetProvider::class.java)
            val ids = manager.getAppWidgetIds(component)
            for (id in ids) {
                updateAppWidget(context, manager, id)
            }
        }

        private fun resolveSnapshotFile(context: Context): File? {
            val candidates = listOf(
                File(context.filesDir, "widget_snapshot.json"),
                File(context.filesDir, "com.codeandchaos.ddeck/widget_snapshot.json"),
                File(context.noBackupFilesDir, "widget_snapshot.json")
            )
            return candidates.firstOrNull { it.exists() }
        }

        private fun updateAppWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val views = RemoteViews(context.packageName, R.layout.ddeck_widget)

            val launchIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                0,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_root, pendingIntent)

            var totalPending = 0
            val items = mutableListOf<String>()

            try {
                val file = resolveSnapshotFile(context)
                if (file != null) {
                    val json = JSONObject(file.readText())
                    totalPending = json.optInt("totalPending", 0)
                    val arr = json.optJSONArray("items")
                    if (arr != null) {
                        for (i in 0 until minOf(arr.length(), 3)) {
                            items.add(arr.optString(i))
                        }
                    }
                }
            } catch (_: Exception) {
            }

            views.setTextViewText(R.id.widget_count, "$totalPending pending")

            val rowIds = listOf(R.id.widget_item_1, R.id.widget_item_2, R.id.widget_item_3)
            if (items.isEmpty()) {
                views.setTextViewText(R.id.widget_item_1, "All clear — tap to add")
                views.setViewVisibility(R.id.widget_item_1, View.VISIBLE)
                views.setViewVisibility(R.id.widget_item_2, View.GONE)
                views.setViewVisibility(R.id.widget_item_3, View.GONE)
            } else {
                for (idx in rowIds.indices) {
                    if (idx < items.size) {
                        views.setTextViewText(rowIds[idx], "• ${items[idx]}")
                        views.setViewVisibility(rowIds[idx], View.VISIBLE)
                    } else {
                        views.setViewVisibility(rowIds[idx], View.GONE)
                    }
                }
            }

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
