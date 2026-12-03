// Warm-up and stretch moves the databases don't have; instructions written for this app.

import { Exercise, Muscle } from '../types';

const app = (id: string, name: string, primary: Muscle[], secondary: Muscle[], instructions: string[]): Exercise => ({
  id: `app:${id}`,
  origin: 'app',
  name,
  force: null,
  level: 'beginner',
  mechanic: null,
  equipment: 'body only',
  primary,
  secondary,
  category: 'stretching',
  instructions,
  images: 0,
});

export const APP_STRETCHES: Exercise[] = [
  app('jumping-jacks', 'Jumping Jacks', ['calves'], ['shoulders', 'quadriceps', 'glutes'], [
    'Stand tall with feet together and arms by your sides.',
    'Jump your feet out wider than your hips while sweeping your arms overhead.',
    'Jump back to the start. Keep a steady, comfortable rhythm to raise your heart rate.',
  ]),
  app('high-knees', 'High Knees (marching or jogging)', ['quadriceps'], ['abdominals', 'calves', 'glutes'], [
    'Stand tall and march or jog on the spot.',
    'Drive each knee up toward hip height, pumping the opposite arm.',
    'Start easy and build speed as you warm up. Marching is fine if jumping isn’t comfortable.',
  ]),
  app('leg-swings', 'Leg Swings (front to back)', ['hamstrings'], ['quadriceps', 'glutes'], [
    'Stand side-on to a wall or chair and hold it for balance.',
    'Swing the outside leg forward and back like a pendulum, keeping your torso upright.',
    'Start small and let the swing get bigger as you loosen up. Switch legs halfway.',
  ]),
  app('lateral-leg-swings', 'Leg Swings (side to side)', ['adductors'], ['abductors', 'glutes'], [
    'Face a wall or chair and hold it with both hands.',
    'Swing one leg across your body and then out to the side, keeping hips square.',
    'Gradually increase the range. Switch legs halfway.',
  ]),
  app('open-books', 'Open Books (thoracic rotation)', ['middle back'], ['chest', 'shoulders'], [
    'Lie on your side with knees bent to 90° and arms straight out in front, palms together.',
    'Keeping your knees together, sweep the top arm up and over to the other side, following it with your eyes, so your chest opens to the ceiling.',
    'Pause, breathe out, then return. Switch sides halfway.',
  ]),
  app('cossack-squat', 'Cossack Squat (bodyweight)', ['adductors'], ['quadriceps', 'glutes', 'hamstrings'], [
    'Stand with feet very wide, toes slightly out.',
    'Shift your weight to one side and sit down into that hip, keeping the other leg straight with toes up.',
    'Push back up through the middle and shift to the other side. Go only as low as is comfortable.',
  ]),
  app('bw-good-morning', 'Bodyweight Good Morning', ['hamstrings'], ['lower back', 'glutes'], [
    'Stand with feet hip-width apart, hands lightly behind your head, knees soft.',
    'Push your hips back and hinge forward with a flat back until you feel a stretch in your hamstrings.',
    'Squeeze your glutes to stand back up. Move slowly and smoothly.',
  ]),
  app('torso-twists', 'Standing Torso Twists', ['abdominals'], ['middle back', 'lower back'], [
    'Stand with feet shoulder-width apart, arms bent in front of your chest.',
    'Rotate your upper body side to side, letting your back heel lift and pivot.',
    'Keep it relaxed and controlled, gradually turning further.',
  ]),
  app('cross-body-shoulder', 'Cross-Body Shoulder Stretch', ['shoulders'], ['middle back', 'triceps'], [
    'Bring one arm straight across your chest.',
    'Use the other forearm to gently pull it closer, just above the elbow.',
    'Keep the shoulder down and relaxed. Breathe slowly and hold, then switch arms.',
  ]),
  app('doorway-chest', 'Doorway Chest Stretch', ['chest'], ['shoulders', 'biceps'], [
    'Stand in a doorway and place your forearm on the frame with the elbow at shoulder height.',
    'Step through gently until you feel a stretch across the chest and front of the shoulder.',
    'Keep your chest tall and don’t force it. Hold, then switch sides.',
  ]),
  app('pigeon', 'Pigeon Stretch', ['glutes'], ['abductors', 'lower back'], [
    'From hands and knees, bring one knee forward behind the same-side wrist, shin angled across your body.',
    'Slide the other leg straight back and lower your hips toward the floor.',
    'Stay tall or fold forward over the front leg. Hold, breathing into the hip, then switch sides.',
  ]),
  app('cobra', 'Cobra Stretch', ['abdominals'], ['lower back', 'quadriceps'], [
    'Lie face down with hands under your shoulders.',
    'Gently press up, lifting your chest while keeping your hips on the floor and shoulders down.',
    'Only go as high as is comfortable for your lower back. Hold and breathe.',
  ]),
];
