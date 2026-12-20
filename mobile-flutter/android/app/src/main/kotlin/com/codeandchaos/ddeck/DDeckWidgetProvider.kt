package com.codeandchaos.ddeck

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.view.View
import android.widget.RemoteViews

class DDeckWidgetProvider : AppWidgetProvider() {

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        when (intent.action) {
            ACTION_TOGGLE_TASK -> {
                val taskId = intent.getStringExtra("taskId")
                if (!taskId.isNullOrEmpty()) {
                    DDeckDataStore.toggleTaskCompleted(context, taskId)
                }
            }
            ACTION_PREV_LIST -> {
                DDeckDataStore.shiftSelectedListIndex(context, -1)
                updateAllWidgets(context)
            }
            ACTION_NEXT_LIST -> {
                DDeckDataStore.shiftSelectedListIndex(context, 1)
                updateAllWidgets(context)
            }
        }
    }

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
        const val ACTION_TOGGLE_TASK = "com.codeandchaos.ddeck.WIDGET_TOGGLE_TASK"
        const val ACTION_PREV_LIST = "com.codeandchaos.ddeck.WIDGET_PREV_LIST"
        const val ACTION_NEXT_LIST = "com.codeandchaos.ddeck.WIDGET_NEXT_LIST"

        fun updateAllWidgets(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val component = ComponentName(context, DDeckWidgetProvider::class.java)
            val ids = manager.getAppWidgetIds(component)
            for (id in ids) {
                updateAppWidget(context, manager, id)
            }
        }

        private fun accentColorForTheme(themeKey: String): Int {
            return when (themeKey) {
                "spDark", "spLight", "zen", "slate", "transparent" -> Color.parseColor("#6495ED")
                "darkBase", "dracula" -> Color.parseColor("#FF4081")
                "velvet" -> Color.parseColor("#A05DB1")
                "catppuccin" -> Color.parseColor("#CBA6F7")
                "plainspace" -> Color.parseColor("#C87154")
                "glass", "cobaltIce" -> Color.parseColor("#4A9EFF")
                "everforest" -> Color.parseColor("#29A1AA")
                "graphite" -> Color.parseColor("#38BDF8")
                "nord" -> Color.parseColor("#88C0D0")
                "evergreen", "translucent" -> Color.parseColor("#10B981")
                "espresso" -> Color.parseColor("#FBBF24")
                "taskeeLime" -> Color.parseColor("#D4E157")
                else -> Color.parseColor("#6495ED")
            }
        }

        private fun updateAppWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val views = RemoteViews(context.packageName, R.layout.ddeck_widget)
            val snapshot = DDeckDataStore.loadSnapshot(context)
            val listIdx = DDeckDataStore.getSelectedListIndex(context, snapshot.lists.size)
            val activeList = snapshot.lists.getOrNull(listIdx) ?: WidgetListInfo("inbox", "Quick Tasks", "⚡")
            val accentColor = accentColorForTheme(snapshot.theme)

            val launchIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val launchPending = PendingIntent.getActivity(
                context,
                100 + appWidgetId,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_title, launchPending)

            val quickAddIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra("quick_add", true)
            }
            val quickAddPending = PendingIntent.getActivity(
                context,
                200 + appWidgetId,
                quickAddIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_quick_add, quickAddPending)

            val prevIntent = Intent(context, DDeckWidgetProvider::class.java).apply {
                action = ACTION_PREV_LIST
            }
            views.setOnClickPendingIntent(
                R.id.widget_prev_list,
                PendingIntent.getBroadcast(
                    context,
                    301,
                    prevIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
            )

            val nextIntent = Intent(context, DDeckWidgetProvider::class.java).apply {
                action = ACTION_NEXT_LIST
            }
            views.setOnClickPendingIntent(
                R.id.widget_next_list,
                PendingIntent.getBroadcast(
                    context,
                    302,
                    nextIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
            )

            val listTasks = snapshot.tasks
                .filter { it.listId == activeList.id && !it.completed }
                .sortedByDescending { it.pinned }
            val fallbackTasks = if (listTasks.isEmpty() && snapshot.lists.size == 1) {
                snapshot.tasks.filter { !it.completed }.sortedByDescending { it.pinned }
            } else {
                listTasks
            }

            views.setTextViewText(R.id.widget_title, "${activeList.icon} ${activeList.name}")
            views.setTextViewText(R.id.widget_count, "${fallbackTasks.size} pending")
            views.setTextColor(R.id.widget_count, accentColor)
            views.setTextColor(R.id.widget_quick_add, accentColor)

            val rowIds = listOf(R.id.widget_row_1, R.id.widget_row_2, R.id.widget_row_3)
            val checkIds = listOf(R.id.widget_check_1, R.id.widget_check_2, R.id.widget_check_3)
            val textIds = listOf(R.id.widget_item_1, R.id.widget_item_2, R.id.widget_item_3)

            if (fallbackTasks.isEmpty()) {
                views.setViewVisibility(R.id.widget_row_1, View.VISIBLE)
                views.setTextViewText(R.id.widget_check_1, "•")
                views.setTextViewText(R.id.widget_item_1, "All clear — tap + to add")
                views.setOnClickPendingIntent(R.id.widget_row_1, quickAddPending)
                views.setViewVisibility(R.id.widget_row_2, View.GONE)
                views.setViewVisibility(R.id.widget_row_3, View.GONE)
            } else {
                for (idx in rowIds.indices) {
                    if (idx < fallbackTasks.size) {
                        val task = fallbackTasks[idx]
                        views.setViewVisibility(rowIds[idx], View.VISIBLE)
                        views.setTextViewText(checkIds[idx], if (task.pinned) "★" else "○")
                        views.setTextColor(checkIds[idx], accentColor)
                        views.setTextViewText(textIds[idx], task.title)

                        val toggleIntent = Intent(context, DDeckWidgetProvider::class.java).apply {
                            action = ACTION_TOGGLE_TASK
                            putExtra("taskId", task.id)
                        }
                        val togglePending = PendingIntent.getBroadcast(
                            context,
                            400 + idx,
                            toggleIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(rowIds[idx], togglePending)
                    } else {
                        views.setViewVisibility(rowIds[idx], View.GONE)
                    }
                }
            }

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
