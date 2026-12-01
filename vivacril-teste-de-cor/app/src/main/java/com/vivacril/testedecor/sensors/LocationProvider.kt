package com.vivacril.testedecor.sensors

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Looper
import androidx.core.content.ContextCompat

/** Localização do aparelho sem Google Play Services. Aproximada basta: 100 km de erro ≈ 1° na posição do sol. */
class LocationProvider(private val context: Context) : LocationListener {
    private val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    @Volatile var location: Location? = null; private set

    val permitted get() = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    fun start() {
        if (!permitted) return
        try {
            for (p in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER)) {
                val l = if (lm.isProviderEnabled(p) || p == LocationManager.PASSIVE_PROVIDER) lm.getLastKnownLocation(p) else null
                if (l != null && (location == null || l.time > location!!.time)) location = l
            }
            for (p in listOf(LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER))
                if (lm.isProviderEnabled(p)) lm.requestLocationUpdates(p, 60_000L, 100f, this, Looper.getMainLooper())
        } catch (_: SecurityException) { } catch (_: IllegalArgumentException) { }
    }

    fun stop() { try { lm.removeUpdates(this) } catch (_: SecurityException) { } }

    override fun onLocationChanged(l: Location) { location = l }
    override fun onProviderEnabled(provider: String) {}
    override fun onProviderDisabled(provider: String) {}
}
