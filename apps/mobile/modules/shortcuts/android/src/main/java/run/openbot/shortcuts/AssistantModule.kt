package run.openbot.shortcuts

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val EVENT = "onAssistantOpen"

class AssistantModule : Module() {
  private var observing = false
  private var pending: String? = null

  override fun definition() = ModuleDefinition {
    Name("OpenBotAssistant")
    Events(EVENT)

    Constant("supported") {
      appContext.reactContext?.assistantAvailable() == true
    }

    Function("status") {
      val context = appContext.reactContext
      when {
        context == null || !context.assistantSelected() -> "other"
        context.assistantActive() -> "active"
        else -> "selected"
      }
    }

    AsyncFunction("openSettings") {
      appContext.currentActivity?.let { openSettings(it) } ?: false
    }.runOnQueue(Queues.MAIN)

    Function("takeGesture") { id: String ->
      appContext.currentActivity?.let { AssistantGesture.take(it, id) } ?: false
    }

    OnStartObserving {
      synchronized(this@AssistantModule) { observing = true }
      receive(appContext.currentActivity?.intent)
    }
    OnStopObserving {
      synchronized(this@AssistantModule) { observing = false }
    }
    OnNewIntent { intent -> receive(intent) }
    OnActivityEntersForeground { receive(appContext.currentActivity?.intent) }
    OnActivityEntersBackground { AssistantGesture.onBackground() }
  }

  @Synchronized
  private fun receive(intent: Intent?) {
    if (intent?.action == Intent.ACTION_ASSIST) {
      intent.action = Intent.ACTION_MAIN
      if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0) {
        pending = AssistantGesture.deliver(intent).orEmpty()
      }
    }
    if (!observing) return
    val gesture = pending ?: return
    pending = null
    sendEvent(EVENT, mapOf("gesture" to gesture))
  }

  private fun openSettings(activity: Activity): Boolean {
    val assistant = Intent(Settings.ACTION_VOICE_INPUT_SETTINGS)
      .setClassName("com.android.settings", "com.android.settings.Settings\$ManageAssistActivity")
    for (intent in listOf(assistant, Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS), Intent(Settings.ACTION_SETTINGS))) {
      try {
        activity.startActivity(intent)
        return true
      } catch (_: ActivityNotFoundException) {
        continue
      } catch (_: SecurityException) {
        continue
      }
    }
    return false
  }
}
