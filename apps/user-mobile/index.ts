// Background tasks must be defined before the app renders so the OS can wake
// them when the app is closed (live SOS tracking and danger-zone geofencing).
import './lib/sosTracking';
import './lib/geofencing';

import 'expo-router/entry';
