package run.openbot.health

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.withContext

private const val PROVIDER_PAGE =
  "market://details?id=com.google.android.apps.healthdata&url=healthconnect%3A%2F%2Fonboarding"

class HealthPrivacyActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://openbot.run/privacy-policy")))
    finish()
  }
}

class HealthModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext)
  private val client get() = HealthConnectClient.getOrCreate(context)
  private val installed get() = HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE
  private val preferences get() = context.getSharedPreferences("run.openbot.health", Context.MODE_PRIVATE)
  private val asked get() = preferences.getStringSet("asked", null).orEmpty()

  private suspend fun showPermissionSheet(permissions: Set<String>) = withContext(Dispatchers.Main) {
    val activity = appContext.throwingActivity as ComponentActivity
    activity.lifecycleScope.async {
      val answered = CompletableDeferred<Unit>()
      val contract = PermissionController.createRequestPermissionResultContract()
      val sheet = activity.activityResultRegistry.register("openbot.health.${System.nanoTime()}", contract) {
        answered.complete(Unit)
      }
      try {
        sheet.launch(permissions)
        answered.await()
      } finally {
        sheet.unregister()
      }
    }.await()
  }

  override fun definition() = ModuleDefinition {
    Name("OpenBotHealth")

    Function("isAvailable") {
      HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_UNAVAILABLE
    }

    Function("openSettings") {
      appContext.throwingActivity.startActivity(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS))
    }

    AsyncFunction("needsAuthorization") Coroutine { read: List<String>, write: List<String>, start: Double? ->
      if (!installed) return@Coroutine true
      val needed = healthPermissions(client, read, write, start)
      val granted = client.permissionController.getGrantedPermissions()
      needed.any { it !in granted && it !in asked } || (needed - HISTORY).let { it.isNotEmpty() && it.none(granted::contains) }
    }

    AsyncFunction("requestAuthorization") Coroutine { read: List<String>, write: List<String>, start: Double? ->
      if (!installed) {
        appContext.throwingActivity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(PROVIDER_PAGE)))
        throw CodedException("Health Connect is not installed or needs an update.")
      }
      val needed = healthPermissions(client, read, write, start)
      showPermissionSheet(needed)
      preferences.edit().putStringSet("asked", asked + needed).apply()
    }

    AsyncFunction("read") Coroutine { options: HealthReadOptions ->
      HealthReader(client, client.permissionController.getGrantedPermissions(), options).read()
    }

    AsyncFunction("write") Coroutine { entries: List<HealthWriteOptions> ->
      entries.map { writeHealthEntry(client, it) }
    }
  }
}
