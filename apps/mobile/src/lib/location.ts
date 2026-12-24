import * as Location from 'expo-location';

/**
 * Roughly where the phone is, or null when it is not allowed to say. Permission is asked only with
 * `ask`, which is for the moment the person taps something that needs it.
 */
export async function currentPosition(
  ask: boolean,
): Promise<{ latitude: number; longitude: number } | null> {
  let permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted && ask && permission.canAskAgain)
    permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return null;
  const { coords } =
    (await Location.getLastKnownPositionAsync({ maxAge: 3_600_000 })) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
  return { latitude: coords.latitude, longitude: coords.longitude };
}
