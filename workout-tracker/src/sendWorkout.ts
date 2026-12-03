// Sends a finished workout's calories to the Recipe Book app.

import { Alert, Linking } from 'react-native';
import { workoutLink } from './link';
import { Workout } from './types';

export async function sendToRecipeBook(w: Workout, save: (w: Workout) => void): Promise<void> {
  const url = workoutLink(w);
  if (!url) {
    Alert.alert('No calorie estimate', 'Add your weight in Profile so the workout has a calorie estimate to send.');
    return;
  }
  try {
    await Linking.openURL(url);
    save({ ...w, sentToRecipeBook: true });
  } catch {
    Alert.alert('Recipe Book isn’t installed', 'Install the Recipe Book app to count workout calories with your food.');
  }
}
