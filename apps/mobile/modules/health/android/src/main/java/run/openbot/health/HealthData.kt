@file:OptIn(ExperimentalMindfulnessSessionApi::class)

package run.openbot.health

import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.aggregate.AggregateMetric
import androidx.health.connect.client.aggregate.AggregationResult
import androidx.health.connect.client.feature.ExperimentalMindfulnessSessionApi
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.BodyFatRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.HydrationRecord
import androidx.health.connect.client.records.MindfulnessSessionRecord
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.health.connect.client.units.Energy
import androidx.health.connect.client.units.Length
import androidx.health.connect.client.units.Mass
import androidx.health.connect.client.units.Percentage
import androidx.health.connect.client.units.Volume
import expo.modules.kotlin.records.Field
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.temporal.TemporalAdjusters
import java.time.temporal.WeekFields
import java.util.Locale
import java.util.UUID
import kotlin.math.pow
import kotlin.math.roundToLong
import kotlin.reflect.KClass
import kotlinx.coroutines.CancellationException
import org.json.JSONObject

class HealthReadOptions : expo.modules.kotlin.records.Record {
  @Field val types: List<String> = emptyList()
  @Field val start: Double = 0.0
  @Field val end: Double = 0.0
  @Field val interval: String = "day"
}

class HealthWriteOptions : expo.modules.kotlin.records.Record {
  @Field val type: String = ""
  @Field val value: Double? = null
  @Field val start: Double = 0.0
  @Field val end: Double? = null
  @Field val activity: String? = null
  @Field val energyKcal: Double? = null
  @Field val distanceMeters: Double? = null
}

const val HISTORY = HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY
private const val WORKOUT_LIMIT = 30
private const val BUCKET_LIMIT = 400
private const val RECENT_SERIES = 50

private val RECORDS: Map<String, KClass<out Record>> = mapOf(
  "steps" to StepsRecord::class,
  "distance" to DistanceRecord::class,
  "activeEnergy" to ActiveCaloriesBurnedRecord::class,
  "heartRate" to HeartRateRecord::class,
  "restingHeartRate" to RestingHeartRateRecord::class,
  "heartRateVariability" to HeartRateVariabilityRmssdRecord::class,
  "sleep" to SleepSessionRecord::class,
  "workouts" to ExerciseSessionRecord::class,
  "weight" to WeightRecord::class,
  "bodyFat" to BodyFatRecord::class,
  "water" to HydrationRecord::class,
  "caffeine" to NutritionRecord::class,
  "dietaryEnergy" to NutritionRecord::class,
  "protein" to NutritionRecord::class,
  "carbohydrates" to NutritionRecord::class,
  "fat" to NutritionRecord::class,
  "mindfulMinutes" to MindfulnessSessionRecord::class,
)

private class Metric<T : Any>(val key: AggregateMetric<T>, val decimals: Int, val number: (T) -> Double) {
  fun of(result: AggregationResult) = result[key]?.let { rounded(number(it), decimals) }
}

private val ENERGY = Metric(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL, 0) { it.inKilocalories }
private val DISTANCE = Metric(DistanceRecord.DISTANCE_TOTAL, 0) { it.inMeters }

private val TOTALS = mapOf(
  "steps" to Metric(StepsRecord.COUNT_TOTAL, 0) { it.toDouble() },
  "distance" to DISTANCE,
  "activeEnergy" to ENERGY,
  "water" to Metric(HydrationRecord.VOLUME_TOTAL, 0) { it.inMilliliters },
  "caffeine" to Metric(NutritionRecord.CAFFEINE_TOTAL, 0) { it.inMilligrams },
  "dietaryEnergy" to Metric(NutritionRecord.ENERGY_TOTAL, 0) { it.inKilocalories },
  "protein" to Metric(NutritionRecord.PROTEIN_TOTAL, 1) { it.inGrams },
  "carbohydrates" to Metric(NutritionRecord.TOTAL_CARBOHYDRATE_TOTAL, 1) { it.inGrams },
  "fat" to Metric(NutritionRecord.TOTAL_FAT_TOTAL, 1) { it.inGrams },
)

private val HEART_RATE = listOf(HeartRateRecord.BPM_AVG, HeartRateRecord.BPM_MIN, HeartRateRecord.BPM_MAX)
  .map { metric -> Metric(metric, 1) { it.toDouble() } }

private val ACTIVITIES = mapOf(
  "running" to ExerciseSessionRecord.EXERCISE_TYPE_RUNNING,
  "walking" to ExerciseSessionRecord.EXERCISE_TYPE_WALKING,
  "cycling" to ExerciseSessionRecord.EXERCISE_TYPE_BIKING,
  "swimming" to ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL,
  "hiking" to ExerciseSessionRecord.EXERCISE_TYPE_HIKING,
  "yoga" to ExerciseSessionRecord.EXERCISE_TYPE_YOGA,
  "strengthTraining" to ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
  "hiit" to ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING,
  "elliptical" to ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL,
  "rowing" to ExerciseSessionRecord.EXERCISE_TYPE_ROWING,
  "dance" to ExerciseSessionRecord.EXERCISE_TYPE_DANCING,
  "pilates" to ExerciseSessionRecord.EXERCISE_TYPE_PILATES,
  "tennis" to ExerciseSessionRecord.EXERCISE_TYPE_TENNIS,
  "soccer" to ExerciseSessionRecord.EXERCISE_TYPE_SOCCER,
  "basketball" to ExerciseSessionRecord.EXERCISE_TYPE_BASKETBALL,
  "climbing" to ExerciseSessionRecord.EXERCISE_TYPE_ROCK_CLIMBING,
  "stairs" to ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING,
)

private val ACTIVITY_NAMES = ACTIVITIES.entries.associate { (name, type) -> type to name } + mapOf(
  ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL to "running",
  ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY to "cycling",
  ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER to "swimming",
  ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING to "strengthTraining",
  ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE to "rowing",
  ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING_MACHINE to "stairs",
)

private val ASLEEP = setOf(
  SleepSessionRecord.STAGE_TYPE_SLEEPING,
  SleepSessionRecord.STAGE_TYPE_LIGHT,
  SleepSessionRecord.STAGE_TYPE_DEEP,
  SleepSessionRecord.STAGE_TYPE_REM,
)

private val AWAKE = setOf(
  SleepSessionRecord.STAGE_TYPE_AWAKE,
  SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED,
  SleepSessionRecord.STAGE_TYPE_OUT_OF_BED,
)

private fun rounded(value: Double, decimals: Int) = 10.0.pow(decimals).let { (value * it).roundToLong() / it }

private fun minutes(duration: Duration) = (duration.seconds / 60.0).roundToLong()

private fun recordsOf(type: String): List<KClass<out Record>> =
  listOfNotNull(RECORDS[type]) +
    if (type == "workouts") listOf(ActiveCaloriesBurnedRecord::class, DistanceRecord::class) else emptyList()

private fun unrestrictedSince() = Instant.now().minus(Duration.ofDays(30))

fun healthPermissions(client: HealthConnectClient, read: List<String>, write: List<String>, start: Double?): Set<String> {
  fun has(feature: Int) =
    client.features.getFeatureStatus(feature) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
  val mindfulness = has(HealthConnectFeatures.FEATURE_MINDFULNESS_SESSION)
  fun records(types: List<String>) = types.filter { it != "mindfulMinutes" || mindfulness }.flatMap(::recordsOf)
  val reads = records(read).map { HealthPermission.getReadPermission(it) }
  val older = start != null && Instant.ofEpochMilli(start.toLong()) < unrestrictedSince()
  val history = listOf(HISTORY).filter { older && has(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_HISTORY) }
  return (reads + history + records(write).map { HealthPermission.getWritePermission(it) }).toSet()
}

private class Span(val start: Instant, val end: Instant)

private fun merged(spans: List<Span>): Duration {
  var total = Duration.ZERO
  var covered = Instant.MIN
  for (span in spans.sortedBy { it.start }) {
    if (span.end <= covered) continue
    total += Duration.between(maxOf(span.start, covered), span.end)
    covered = span.end
  }
  return total
}

class HealthReader(
  private val client: HealthConnectClient,
  private val granted: Set<String>,
  private val options: HealthReadOptions,
) {
  private val zone = ZoneId.systemDefault()
  private val requested = Instant.ofEpochMilli(options.start.toLong())
  private val end = Instant.ofEpochMilli(options.end.toLong())
  private val limit = if (HISTORY in granted) Instant.EPOCH else unrestrictedSince()
  private val readableFrom = limit.takeIf { it > requested }
  private val start = maxOf(requested, limit)
  private val buckets = buckets()

  private fun buckets(): List<Span> {
    val first = requested.atZone(zone).toLocalDate()
    var day = when (options.interval) {
      "day" -> first
      "week" -> first.with(TemporalAdjusters.previousOrSame(WeekFields.of(Locale.getDefault()).firstDayOfWeek))
      "month" -> first.withDayOfMonth(1)
      else -> return listOf(Span(requested, end))
    }
    return buildList {
      while (day.atStartOfDay(zone).toInstant() < end && size < BUCKET_LIMIT) {
        val next = when (options.interval) {
          "day" -> day.plusDays(1)
          "week" -> day.plusWeeks(1)
          else -> day.plusMonths(1)
        }
        add(Span(day.atStartOfDay(zone).toInstant(), next.atStartOfDay(zone).toInstant()))
        day = next
      }
    }
  }

  private fun canRead(record: KClass<out Record>) = HealthPermission.getReadPermission(record) in granted

  private fun complete(bucket: Span) = readableFrom == null || bucket.start >= readableFrom

  private fun bucketOf(time: Instant) =
    if (time == buckets.last().end) buckets.lastIndex else buckets.indexOfFirst { time >= it.start && time < it.end }

  private fun <T, R> perBucket(items: List<T>, time: (T) -> Instant, value: (List<T>) -> R): List<R?> {
    val found = items.groupBy { bucketOf(time(it)) }
    return buckets.mapIndexed { index, bucket -> found[index]?.takeIf { complete(bucket) }?.let(value) }
  }

  private suspend inline fun <reified T : Record> records(from: Instant): List<T> {
    val found = mutableListOf<T>()
    var page: String? = null
    do {
      val response =
        client.readRecords(ReadRecordsRequest(T::class, TimeRangeFilter.between(from, end), pageToken = page))
      found += response.records
      page = response.pageToken
    } while (!page.isNullOrEmpty())
    return found
  }

  private suspend fun <R> aggregates(metrics: List<Metric<*>>, value: (AggregationResult) -> R?): List<R?> =
    buckets.map { bucket ->
      val range = Span(maxOf(bucket.start, start), minOf(bucket.end, end))
      if (!complete(bucket) || range.start >= range.end) null
      else value(
        client.aggregate(
          AggregateRequest(metrics.map { it.key }.toSet(), TimeRangeFilter.between(range.start, range.end))
        )
      )
    }

  private suspend fun samples(type: String): List<Pair<Instant, Double>> = when (type) {
    "restingHeartRate" -> records<RestingHeartRateRecord>(start).map { it.time to it.beatsPerMinute.toDouble() }
    "weight" -> records<WeightRecord>(start).map { it.time to it.weight.inKilograms }
    "bodyFat" -> records<BodyFatRecord>(start).map { it.time to it.percentage.value }
    else -> records<HeartRateVariabilityRmssdRecord>(start).map { it.time to it.heartRateVariabilityMillis }
  }

  private suspend fun recentHeartRate(): List<Pair<Instant, Double>> = client.readRecords(
    ReadRecordsRequest(
      HeartRateRecord::class,
      TimeRangeFilter.between(start, end),
      ascendingOrder = false,
      pageSize = RECENT_SERIES,
    )
  ).records.flatMap { it.samples }.filter { it.time >= start && it.time < end }
    .map { it.time to it.beatsPerMinute.toDouble() }

  private suspend fun sleep(): List<List<Long>?> {
    val nights = mutableListOf<MutableList<SleepSessionRecord>>()
    var nightEnd = Instant.MIN
    for (session in records<SleepSessionRecord>(maxOf(start.minus(Duration.ofDays(1)), limit))) {
      if (nights.isEmpty() || session.startTime > nightEnd.plus(Duration.ofHours(1))) nights.add(mutableListOf())
      nights.last() += session
      nightEnd = maxOf(nightEnd, session.endTime)
    }
    val wake = { night: List<SleepSessionRecord> -> night.maxOf { it.endTime } }
    return perBucket(nights.filter { wake(it) > start }, wake) { found ->
      found.map(::stageMinutes).reduce { sums, night -> sums.zip(night, Long::plus) }
    }
  }

  private fun stageMinutes(night: List<SleepSessionRecord>): List<Long> {
    val sessions = night.map { Span(it.startTime, it.endTime) }
    val unstaged = night.filter { it.stages.isEmpty() }.map { Span(it.startTime, it.endTime) }
    val stages = night.flatMap { it.stages }
    fun spans(types: Set<Int>) = stages.filter { it.stage in types }.map { Span(it.startTime, it.endTime) }
    return listOf(
      spans(ASLEEP) + unstaged,
      sessions,
      spans(AWAKE),
      spans(setOf(SleepSessionRecord.STAGE_TYPE_LIGHT)),
      spans(setOf(SleepSessionRecord.STAGE_TYPE_DEEP)),
      spans(setOf(SleepSessionRecord.STAGE_TYPE_REM)),
    ).map { minutes(merged(it)) }
  }

  private suspend fun mindfulness(): List<Long?> =
    perBucket(records<MindfulnessSessionRecord>(start), { it.startTime }) { found ->
      minutes(merged(found.map { Span(it.startTime, it.endTime) }))
    }

  private suspend fun workouts(): List<List<Any?>> {
    val metrics = listOf(ActiveCaloriesBurnedRecord::class to ENERGY.key, DistanceRecord::class to DISTANCE.key)
      .filter { canRead(it.first) }.map { it.second }.toSet()
    return client.readRecords(
      ReadRecordsRequest(
        ExerciseSessionRecord::class,
        TimeRangeFilter.between(start, end),
        ascendingOrder = false,
        pageSize = WORKOUT_LIMIT + 1,
      )
    ).records.mapIndexed { index, session ->
      val sums = if (metrics.isEmpty() || index == WORKOUT_LIMIT) null else client.aggregate(
        AggregateRequest(
          metrics,
          TimeRangeFilter.between(session.startTime, session.endTime),
          setOf(session.metadata.dataOrigin),
        )
      )
      listOf(
        ACTIVITY_NAMES[session.exerciseType] ?: "other",
        session.startTime.toString(),
        minutes(Duration.between(session.startTime, session.endTime)),
        sums?.let(ENERGY::of),
        sums?.let(DISTANCE::of),
      )
    }
  }

  suspend fun read(): String {
    val totals = mutableMapOf<String, Any>()
    val ranges = mutableMapOf<String, Any>()
    val latest = mutableMapOf<String, Any>()
    val unavailable = mutableListOf<String>()
    val answer = mutableMapOf<String, Any>(
      "v" to 1,
      "source" to "healthConnect",
      "timeZone" to zone.id,
      "buckets" to buckets.map { it.start.atZone(zone).toLocalDate().toString() },
      "totals" to totals,
      "ranges" to ranges,
      "latest" to latest,
      "unavailable" to unavailable,
    )
    readableFrom?.let { answer["readableFrom"] = it.toString() }

    fun addLatest(type: String, samples: List<Pair<Instant, Double>>) {
      samples.maxByOrNull { it.first }?.let { (time, value) -> latest[type] = listOf(rounded(value, 1), time.toString()) }
    }

    suspend fun add(type: String) = when (type) {
      in TOTALS -> totals[type] = TOTALS.getValue(type).let { aggregates(listOf(it), it::of) }
      "mindfulMinutes" -> totals[type] = mindfulness()
      "sleep" -> answer["sleep"] = sleep()
      "workouts" -> {
        val found = workouts()
        answer["workouts"] = found.take(WORKOUT_LIMIT)
        answer["moreWorkouts"] = found.size > WORKOUT_LIMIT
      }
      "heartRate" -> {
        ranges[type] = aggregates(HEART_RATE) { sums -> HEART_RATE.mapNotNull { it.of(sums) }.takeIf { it.size == 3 } }
        addLatest(type, recentHeartRate())
      }
      else -> {
        val found = samples(type)
        ranges[type] = perBucket(found, { it.first }) { bucket ->
          val values = bucket.map { it.second }
          listOf(values.average(), values.min(), values.max()).map { rounded(it, 1) }
        }
        addLatest(type, found)
      }
    }

    val failures = mutableListOf<Exception>()
    for (type in options.types) {
      try {
        if (RECORDS[type]?.let(::canRead) != true) unavailable += type else if (start < end) add(type)
      } catch (error: CancellationException) {
        throw error
      } catch (error: Exception) {
        failures += error
      }
    }
    if (failures.isNotEmpty() && failures.size + unavailable.size == options.types.size) throw failures.first()
    return JSONObject(answer as Map<*, *>).toString()
  }
}

private fun healthRecords(entry: HealthWriteOptions): List<Record> {
  val start = Instant.ofEpochMilli(entry.start.toLong())
  val end = entry.end?.let { Instant.ofEpochMilli(it.toLong()) } ?: start.plusMillis(1)
  val from = ZoneId.systemDefault().rules.getOffset(start)
  val to = ZoneId.systemDefault().rules.getOffset(end)
  val metadata = Metadata.manualEntry(UUID.randomUUID().toString())
  val value = entry.value ?: 0.0
  fun energy(kcal: Double) = ActiveCaloriesBurnedRecord(start, from, end, to, Energy.kilocalories(kcal), metadata)
  fun distance(meters: Double) = DistanceRecord(start, from, end, to, Length.meters(meters), metadata)
  fun nutrition(energy: Energy? = null, caffeine: Mass? = null, protein: Mass? = null, carbohydrates: Mass? = null, fat: Mass? = null) =
    NutritionRecord(
      start, from, end, to, metadata,
      energy = energy, caffeine = caffeine, protein = protein, totalCarbohydrate = carbohydrates, totalFat = fat,
    )
  return when (entry.type) {
    "steps" -> listOf(StepsRecord(start, from, end, to, value.roundToLong(), metadata))
    "distance" -> listOf(distance(value))
    "activeEnergy" -> listOf(energy(value))
    "heartRate" ->
      listOf(HeartRateRecord(start, from, end, to, listOf(HeartRateRecord.Sample(start, value.roundToLong())), metadata))
    "weight" -> listOf(WeightRecord(start, from, Mass.kilograms(value), metadata))
    "bodyFat" -> listOf(BodyFatRecord(start, from, Percentage(value), metadata))
    "water" -> listOf(HydrationRecord(start, from, end, to, Volume.milliliters(value), metadata))
    "caffeine" -> listOf(nutrition(caffeine = Mass.milligrams(value)))
    "dietaryEnergy" -> listOf(nutrition(energy = Energy.kilocalories(value)))
    "protein" -> listOf(nutrition(protein = Mass.grams(value)))
    "carbohydrates" -> listOf(nutrition(carbohydrates = Mass.grams(value)))
    "fat" -> listOf(nutrition(fat = Mass.grams(value)))
    "sleep" -> listOf(SleepSessionRecord(start, from, end, to, metadata))
    "mindfulMinutes" -> listOf(
      MindfulnessSessionRecord(
        start, from, end, to, metadata, MindfulnessSessionRecord.MINDFULNESS_SESSION_TYPE_UNKNOWN,
      )
    )
    "workouts" -> {
      val type = ACTIVITIES[entry.activity]
      val title = entry.activity?.takeIf { type == null && it != "other" }
        ?.replace(Regex("[A-Z]")) { " " + it.value.lowercase() }
      listOfNotNull<Record>(
        ExerciseSessionRecord(
          start, from, end, to, metadata, type ?: ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT, title,
        ),
        entry.energyKcal?.let(::energy),
        entry.distanceMeters?.let(::distance),
      )
    }
    else -> emptyList()
  }
}

suspend fun writeHealthEntry(client: HealthConnectClient, entry: HealthWriteOptions): String = try {
  client.insertRecords(healthRecords(entry))
  "saved"
} catch (error: CancellationException) {
  throw error
} catch (_: SecurityException) {
  "denied"
} catch (_: Exception) {
  "failed"
}
