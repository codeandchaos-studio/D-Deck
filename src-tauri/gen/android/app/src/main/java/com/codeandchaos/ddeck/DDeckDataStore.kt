package com.codeandchaos.ddeck

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class WidgetListInfo(
    val id: String,
    val name: String,
    val icon: String
)

data class WidgetTaskInfo(
    val id: String,
    val listId: String,
    val title: String,
    val completed: Boolean,
    val pinned: Boolean,
    val dueDate: String,
    val dueTime: String
)

data class DeckSnapshot(
    val theme: String,
    val snoozeMinutes: Int,
    val lists: List<WidgetListInfo>,
    val tasks: List<WidgetTaskInfo>
)

object DDeckDataStore {
    const val ACTION_DATA_CHANGED = "com.codeandchaos.ddeck.DATA_CHANGED"
    private const val PREFS_NAME = "ddeck_widget_prefs"
    private const val KEY_LIST_IDX = "widget_list_idx"

    private fun candidateDirs(context: Context): List<File> {
        val list = mutableListOf(
            context.filesDir,
            File(context.filesDir, "com.codeandchaos.ddeck"),
            context.noBackupFilesDir
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            list.add(File(context.dataDir, "files"))
            list.add(File(context.dataDir, "files/com.codeandchaos.ddeck"))
        }
        return list.distinctBy { it.absolutePath }
    }

    fun resolveSnapshotFile(context: Context): File? {
        return candidateDirs(context)
            .map { File(it, "widget_snapshot.json") }
            .firstOrNull { it.exists() }
    }

    fun resolveDataFiles(context: Context): List<File> {
        return candidateDirs(context)
            .flatMap { listOf(File(it, "d-deck-data.json"), File(it, "d-deck-v3-data.json")) }
            .filter { it.exists() }
    }

    fun saveSnapshotJson(context: Context, jsonStr: String) {
        try {
            val outFile = File(context.filesDir, "widget_snapshot.json")
            outFile.parentFile?.mkdirs()
            outFile.writeText(jsonStr)
        } catch (_: Exception) {
        }
    }

    fun getSelectedListIndex(context: Context, listCount: Int): Int {
        if (listCount <= 0) return 0
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val saved = prefs.getInt(KEY_LIST_IDX, 0)
        return ((saved % listCount) + listCount) % listCount
    }

    fun shiftSelectedListIndex(context: Context, delta: Int) {
        val snap = loadSnapshot(context)
        val count = maxOf(1, snap.lists.size)
        val cur = getSelectedListIndex(context, count)
        val next = ((cur + delta) % count + count) % count
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_LIST_IDX, next)
            .apply()
    }

    fun loadSnapshot(context: Context): DeckSnapshot {
        val snapFile = resolveSnapshotFile(context)
        if (snapFile != null) {
            parseJsonToSnapshot(snapFile)?.let { return it }
        }
        for (dataFile in resolveDataFiles(context)) {
            parseJsonToSnapshot(dataFile)?.let { return it }
        }
        return DeckSnapshot(
            theme = "obsidian",
            snoozeMinutes = 10,
            lists = listOf(WidgetListInfo("inbox", "Quick Tasks", "⚡")),
            tasks = emptyList()
        )
    }

    private fun parseJsonToSnapshot(file: File): DeckSnapshot? {
        return try {
            val root = JSONObject(file.readText())
            val settings = root.optJSONObject("settings")
            val theme = settings?.optString("theme")?.ifEmpty { null }
                ?: root.optString("theme", "obsidian").ifEmpty { "obsidian" }
            val snooze = settings?.optInt("snoozeMinutes", 10)
                ?: root.optInt("snoozeMinutes", 10)

            val lists = mutableListOf<WidgetListInfo>()
            val listsArr = root.optJSONArray("lists")
            if (listsArr != null) {
                for (i in 0 until listsArr.length()) {
                    val obj = listsArr.optJSONObject(i) ?: continue
                    lists.add(
                        WidgetListInfo(
                            id = obj.optString("id", "inbox"),
                            name = obj.optString("name", "Quick Tasks"),
                            icon = obj.optString("icon", "📋")
                        )
                    )
                }
            }
            if (lists.isEmpty()) {
                lists.add(WidgetListInfo("inbox", "Quick Tasks", "⚡"))
            }

            val tasks = mutableListOf<WidgetTaskInfo>()
            val tasksArr = root.optJSONArray("tasks")
            if (tasksArr != null) {
                for (i in 0 until tasksArr.length()) {
                    val obj = tasksArr.optJSONObject(i) ?: continue
                    tasks.add(
                        WidgetTaskInfo(
                            id = obj.optString("id", ""),
                            listId = obj.optString("listId", "inbox"),
                            title = obj.optString("title", ""),
                            completed = obj.optBoolean("completed", false),
                            pinned = obj.optBoolean("pinned", false),
                            dueDate = obj.optString("dueDate", ""),
                            dueTime = obj.optString("dueTime", "")
                        )
                    )
                }
            } else {
                // Legacy flat items array fallback
                val itemsArr = root.optJSONArray("items")
                if (itemsArr != null) {
                    for (i in 0 until itemsArr.length()) {
                        val title = itemsArr.optString(i, "")
                        if (title.isNotEmpty()) {
                            tasks.add(
                                WidgetTaskInfo(
                                    id = "legacy-$i",
                                    listId = lists[0].id,
                                    title = title,
                                    completed = false,
                                    pinned = false,
                                    dueDate = "",
                                    dueTime = ""
                                )
                            )
                        }
                    }
                }
            }

            DeckSnapshot(theme, snooze, lists, tasks)
        } catch (_: Exception) {
            null
        }
    }

    fun toggleTaskCompleted(context: Context, taskId: String, forceComplete: Boolean? = null) {
        val nowIso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).format(Date())
        val targets = mutableListOf<File>()
        resolveSnapshotFile(context)?.let { targets.add(it) }
        targets.addAll(resolveDataFiles(context))

        for (file in targets.distinctBy { it.absolutePath }) {
            try {
                val root = JSONObject(file.readText())
                val tasksArr = root.optJSONArray("tasks") ?: continue
                var changed = false
                for (i in 0 until tasksArr.length()) {
                    val obj = tasksArr.optJSONObject(i) ?: continue
                    if (obj.optString("id") == taskId) {
                        val nextDone = forceComplete ?: !obj.optBoolean("completed", false)
                        obj.put("completed", nextDone)
                        if (nextDone) obj.put("completedAt", nowIso) else obj.remove("completedAt")
                        changed = true
                    }
                }
                if (changed) {
                    file.writeText(root.toString())
                }
            } catch (_: Exception) {
            }
        }

        scheduleAllAlarms(context)
        DDeckWidgetProvider.updateAllWidgets(context)
        context.sendBroadcast(Intent(ACTION_DATA_CHANGED).setPackage(context.packageName))
    }

    fun snoozeTask(context: Context, taskId: String, minutes: Int) {
        val cal = Calendar.getInstance().apply {
            add(Calendar.MINUTE, maxOf(1, minutes))
        }
        val dueDate = String.format(
            Locale.US,
            "%04d-%02d-%02d",
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH) + 1,
            cal.get(Calendar.DAY_OF_MONTH)
        )
        val dueTime = String.format(
            Locale.US,
            "%02d:%02d",
            cal.get(Calendar.HOUR_OF_DAY),
            cal.get(Calendar.MINUTE)
        )

        val targets = mutableListOf<File>()
        resolveSnapshotFile(context)?.let { targets.add(it) }
        targets.addAll(resolveDataFiles(context))

        for (file in targets.distinctBy { it.absolutePath }) {
            try {
                val root = JSONObject(file.readText())
                val tasksArr = root.optJSONArray("tasks") ?: continue
                var changed = false
                for (i in 0 until tasksArr.length()) {
                    val obj = tasksArr.optJSONObject(i) ?: continue
                    if (obj.optString("id") == taskId) {
                        obj.put("dueDate", dueDate)
                        obj.put("dueTime", dueTime)
                        obj.put("reminderEnabled", true)
                        obj.put("reminderStages", JSONObject())
                        changed = true
                    }
                }
                if (changed) {
                    file.writeText(root.toString())
                }
            } catch (_: Exception) {
            }
        }

        scheduleAllAlarms(context)
        DDeckWidgetProvider.updateAllWidgets(context)
        context.sendBroadcast(Intent(ACTION_DATA_CHANGED).setPackage(context.packageName))
    }

    fun scheduleAllAlarms(context: Context) {
        val snap = loadSnapshot(context)
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val nowMs = System.currentTimeMillis()
        val sdf = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US)

        for (task in snap.tasks) {
            val reqCode = (task.id.hashCode() and 0x0FFFFFFF)
            val intent = Intent(context, DDeckAlarmReceiver::class.java).apply {
                action = DDeckAlarmReceiver.ACTION_ALARM_FIRE
                putExtra("taskId", task.id)
                putExtra("title", task.title)
                putExtra("dueTime", task.dueTime)
                putExtra("snoozeMinutes", snap.snoozeMinutes)
            }
            val pending = PendingIntent.getBroadcast(
                context,
                reqCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            alarmManager.cancel(pending)

            if (task.completed || task.dueTime.isEmpty()) continue
            val dateStr = task.dueDate.ifEmpty {
                SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
            }
            val triggerAt = try {
                sdf.parse("$dateStr ${task.dueTime}")?.time
            } catch (_: Exception) {
                null
            } ?: continue

            if (triggerAt <= nowMs - 30_000L) continue
            val scheduleMs = maxOf(nowMs + 1_500L, triggerAt)

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    if (alarmManager.canScheduleExactAlarms()) {
                        alarmManager.setExactAndAllowWhileIdle(
                            AlarmManager.RTC_WAKEUP,
                            scheduleMs,
                            pending
                        )
                    } else {
                        alarmManager.setAndAllowWhileIdle(
                            AlarmManager.RTC_WAKEUP,
                            scheduleMs,
                            pending
                        )
                    }
                } else {
                    alarmManager.setExactAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        scheduleMs,
                        pending
                    )
                }
            } catch (_: Exception) {
            }
        }
    }
}
