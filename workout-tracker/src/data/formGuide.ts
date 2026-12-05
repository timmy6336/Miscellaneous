// Form guides written for this app: what to focus on and the common mistakes,
// for the most-used exercises and stretches, plus general cues by movement
// type so every exercise gets something useful.

import { normalize } from '../exercises';
import { Exercise } from '../types';

export type Guide = { cues: string[]; mistakes: string[]; breathe?: string; general?: string };

const G: Record<string, Guide> = {
  // Chest and pressing
  Dumbbell_Bench_Press: {
    cues: ['Squeeze your shoulder blades together and down, and keep them there', 'Feet flat, a slight arch in the upper back', 'Lower until the dumbbells are level with your chest, elbows about 45° from your body', 'Press up and slightly in, without clanking the weights together'],
    mistakes: ['Elbows flared straight out to the sides (hard on the shoulders)', 'Bouncing at the bottom', 'Lifting the hips off the bench'],
    breathe: 'In on the way down, out as you press.',
  },
  Incline_Dumbbell_Press: {
    cues: ['Bench at about 30°; steeper turns it into a shoulder press', 'Shoulder blades pinned back', 'Lower to the upper chest, forearms vertical', 'Press up over your shoulders'],
    mistakes: ['Bench set too steep', 'Shoulders rolling forward at the top', 'Cutting the range short'],
  },
  Dumbbell_Floor_Press: {
    cues: ['Lie with knees bent, feet flat', 'Lower until your upper arms touch the floor, pause briefly', 'Press up without arching off the floor'],
    mistakes: ['Dropping the elbows onto the floor', 'Elbows flared at 90°'],
  },
  Pushups: {
    cues: ['Hands just wider than shoulders, fingers spread', 'Body in one straight line: squeeze glutes and brace your stomach', 'Lower your chest to just above the floor, elbows about 45° back', 'Push the floor away until your arms are straight'],
    mistakes: ['Hips sagging or piking up', 'Head dropping forward', 'Half reps; do an easier version (incline) instead'],
    breathe: 'In on the way down, out as you push.',
  },
  Dumbbell_Flyes: {
    cues: ['Slight bend in the elbows, and keep it fixed', 'Open your arms in a wide arc until you feel a stretch across the chest', 'Bring them back up as if hugging a big tree'],
    mistakes: ['Straightening and bending the elbows (turns it into a press)', 'Going too heavy and too deep'],
  },
  // Back and pulling
  'One-Arm_Dumbbell_Row': {
    cues: ['Flat back, hand and knee on the bench', 'Pull the dumbbell towards your hip, not your chest', 'Lead with the elbow; squeeze the shoulder blade back at the top', 'Lower all the way until you feel a stretch'],
    mistakes: ['Twisting the torso to heave the weight', 'Shrugging the shoulder up to the ear', 'Rounding the back'],
    breathe: 'Out as you pull, in as you lower.',
  },
  'Bent_Over_Two-Dumbbell_Row': {
    cues: ['Hinge at the hips with a flat back, about 45° forward', 'Knees slightly bent, stomach braced', 'Row both dumbbells towards your lower ribs', 'Pause and squeeze, then lower under control'],
    mistakes: ['Back rounding', 'Standing up more with each rep', 'Using momentum'],
  },
  Dumbbell_Incline_Row: {
    cues: ['Lie chest-down on an incline bench', 'Let the arms hang straight, then pull the elbows back past your body', 'Squeeze the shoulder blades together at the top'],
    mistakes: ['Lifting the chest off the bench', 'Shrugging instead of rowing'],
  },
  Pullups: {
    cues: ['Hands just outside shoulder width, palms away', 'Start from a dead hang, then pull your shoulder blades down first', 'Drive the elbows down to your sides until your chin clears the bar', 'Lower all the way under control'],
    mistakes: ['Kicking or swinging', 'Half reps from a bent-arm start', 'Craning the neck to get the chin over'],
  },
  Reverse_Flyes: {
    cues: ['Hinge forward with a flat back, slight bend in the elbows', 'Raise the arms out to the sides, leading with the backs of the hands', 'Squeeze between the shoulder blades'],
    mistakes: ['Going heavy and swinging', 'Shrugging the shoulders up'],
  },
  // Shoulders
  Dumbbell_Shoulder_Press: {
    cues: ['Brace your stomach and squeeze your glutes', 'Start with the dumbbells at shoulder height, wrists stacked over elbows', 'Press straight up until the arms are locked out over your head', 'Lower back to the shoulders'],
    mistakes: ['Leaning back and arching the lower back', 'Stopping short of full lockout', 'Elbows flaring behind the body'],
    breathe: 'Out as you press, in as you lower.',
  },
  Seated_Dumbbell_Press: {
    cues: ['Back against an upright bench', 'Press straight up, finishing with arms over your ears', 'Lower to shoulder height'],
    mistakes: ['Lower back peeling off the pad', 'Bouncing out of the bottom'],
  },
  Side_Lateral_Raise: {
    cues: ['Slight bend in the elbows', 'Raise the arms out to the sides to shoulder height, leading with the elbows', 'Pinkies slightly up or level, not thumbs up', 'Lower slowly: the lowering builds as much as the lift'],
    mistakes: ['Shrugging the traps', 'Swinging the body to get the weight up', 'Going above shoulder height'],
  },
  Arnold_Dumbbell_Press: {
    cues: ['Start with palms facing you at chin height', 'Rotate the palms forward as you press up', 'Reverse the turn on the way down'],
    mistakes: ['Rushing the rotation', 'Arching the back'],
  },
  // Arms
  Dumbbell_Bicep_Curl: {
    cues: ['Elbows pinned to your sides', 'Curl up by bending only at the elbow, turning the palms up', 'Squeeze at the top, lower slowly for 2–3 seconds'],
    mistakes: ['Swinging the body', 'Elbows drifting forward', 'Dropping the weight on the way down'],
    breathe: 'Out as you curl, in as you lower.',
  },
  Hammer_Curls: {
    cues: ['Palms face each other the whole time', 'Elbows stay at your sides', 'Lift to shoulder height, lower slowly'],
    mistakes: ['Swinging', 'Wrists bending'],
  },
  Incline_Dumbbell_Curl: {
    cues: ['Bench at about 45°, arms hanging straight down behind your body', 'Curl without letting the elbows come forward', 'Lower all the way for the full stretch'],
    mistakes: ['Shoulders rolling forward', 'Too heavy to control the stretch'],
  },
  Concentration_Curls: {
    cues: ['Elbow braced against the inside of your thigh', 'Curl up towards the shoulder', 'Squeeze hard at the top, then lower slowly'],
    mistakes: ['Using the shoulder or leaning back to lift'],
  },
  Standing_Dumbbell_Triceps_Extension: {
    cues: ['Hold one dumbbell overhead with both hands', 'Keep the upper arms close to your head and still', 'Lower behind your head by bending the elbows, then straighten'],
    mistakes: ['Elbows flaring wide', 'Arching the lower back; brace your stomach'],
  },
  Lying_Dumbbell_Tricep_Extension: {
    cues: ['Arms straight up over the shoulders', 'Bend only the elbows, lowering the weights beside your head', 'Straighten fully and squeeze'],
    mistakes: ['Upper arms drifting back and forth', 'Going too heavy (hard on the elbows)'],
  },
  Tricep_Dumbbell_Kickback: {
    cues: ['Hinge forward, upper arm parallel to the floor and pinned to your side', 'Straighten the arm back fully and squeeze', 'Lower under control'],
    mistakes: ['Upper arm dropping', 'Swinging the weight'],
  },
  Bench_Dips: {
    cues: ['Hands on the bench edge, fingers forward, hips close to the bench', 'Lower until the upper arms are about parallel to the floor', 'Press back up through the palms'],
    mistakes: ['Going too deep (strains the front of the shoulder)', 'Shoulders shrugging up to the ears'],
  },
  // Legs
  Goblet_Squat: {
    cues: ['Hold the weight against your chest, elbows down', 'Feet shoulder width, toes turned out slightly', 'Sit down between your heels, knees tracking over your toes', 'Chest up; stand by pushing through the whole foot'],
    mistakes: ['Knees caving inward', 'Heels lifting', 'Rounding the back at the bottom'],
    breathe: 'In and brace before going down, out as you stand.',
  },
  Bodyweight_Squat: {
    cues: ['Feet shoulder width, toes out a little', 'Push the hips back and bend the knees together', 'Go as low as you can with a flat back, then stand tall'],
    mistakes: ['Knees caving in', 'Heels coming up', 'Leaning far forward'],
  },
  Dumbbell_Lunges: {
    cues: ['Step long enough that the front shin stays roughly vertical', 'Lower the back knee towards the floor', 'Torso upright; push through the front heel to return'],
    mistakes: ['Front knee collapsing inward', 'Steps too short (all knee)', 'Leaning forward'],
  },
  Split_Squat_with_Dumbbells: {
    cues: ['Feet split front and back, hip width apart (not on a tightrope)', 'Drop straight down until the back knee nearly touches', 'Drive up through the front foot'],
    mistakes: ['Narrow stance making you wobble', 'Front heel lifting'],
  },
  'Stiff-Legged_Dumbbell_Deadlift': {
    cues: ['Soft knees, weights close to your legs', 'Push the hips back with a flat back until you feel the hamstrings stretch', 'Stand up by squeezing the glutes'],
    mistakes: ['Rounding the back to reach lower', 'Turning it into a squat', 'Weights drifting away from the legs'],
  },
  Romanian_Deadlift: {
    cues: ['Knees slightly bent and fixed', 'Hinge: push the hips back, keep the back flat', 'Lower to mid-shin or until the hamstrings stop you', 'Drive the hips forward to stand'],
    mistakes: ['Rounding the lower back', 'Squatting the weight down', 'Leaning back at the top'],
    breathe: 'In and brace at the top, out as you stand.',
  },
  Dumbbell_Step_Ups: {
    cues: ['Whole foot on the box or bench', 'Lean slightly forward and push up through the heel of the top leg', 'Step down slowly'],
    mistakes: ['Pushing off the bottom foot', 'Knee caving in'],
  },
  Butt_Lift_Bridge: {
    cues: ['Feet flat, close enough that you can touch your heels', 'Push through the heels and squeeze the glutes to lift the hips', 'Straight line from knees to shoulders at the top, pause'],
    mistakes: ['Arching the lower back instead of using the glutes', 'Feet too far away (hamstrings take over)'],
  },
  Single_Leg_Glute_Bridge: {
    cues: ['One foot planted, the other leg up', 'Lift the hips level, no tilting', 'Pause and squeeze at the top'],
    mistakes: ['Hips dropping on one side', 'Pushing through the toes'],
  },
  Standing_Dumbbell_Calf_Raise: {
    cues: ['Rise as high as you can onto the balls of the feet', 'Pause at the top', 'Lower slowly all the way down (off a step if you can)'],
    mistakes: ['Bouncing', 'Short range'],
  },
  // Core
  Plank: {
    cues: ['Elbows under the shoulders', 'Body straight from head to heels: squeeze glutes, tuck the tailbone slightly', 'Push the floor away and breathe normally'],
    mistakes: ['Hips sagging', 'Hips piked up', 'Holding your breath'],
  },
  Crunches: {
    cues: ['Hands lightly by your head or across the chest', 'Curl your ribs towards your hips, lifting the shoulder blades', 'Lower slowly'],
    mistakes: ['Pulling on the neck', 'Sitting all the way up with momentum'],
  },
  Russian_Twist: {
    cues: ['Lean back with a long spine', 'Rotate from the ribs, not just the arms', 'Control each side'],
    mistakes: ['Rounding the back', 'Swinging the arms only'],
  },
  Dead_Bug: {
    cues: ['Press your lower back into the floor and keep it there', 'Lower the opposite arm and leg slowly', 'Breathe out as you extend'],
    mistakes: ['Lower back arching off the floor', 'Moving fast'],
  },
  Mountain_Climbers: {
    cues: ['Start in a strong push-up position', 'Drive the knees towards the chest one at a time', 'Hips stay level with the shoulders'],
    mistakes: ['Hips bouncing up', 'Hands creeping forward'],
  },
  // Stretches
  Childs_Pose: { cues: ['Knees wide, big toes together', 'Sit the hips back to the heels', 'Reach the arms long and let the chest sink'], mistakes: ['Holding tension in the shoulders'], breathe: 'Slow breaths into your back.' },
  Kneeling_Hip_Flexor: { cues: ['Back knee down, front foot well forward', 'Tuck the tailbone and squeeze the back glute', 'Shift forward gently until you feel the front of the back hip'], mistakes: ['Arching the lower back instead of tucking', 'Pushing too far'] },
  Seated_Floor_Hamstring_Stretch: { cues: ['Sit tall with the legs straight', 'Hinge forward from the hips with a long back', 'Stop when you feel the back of the thighs'], mistakes: ['Rounding the back to reach the toes', 'Bouncing'] },
  Triceps_Stretch: { cues: ['Reach one hand down between your shoulder blades', 'Gently press the elbow with the other hand', 'Keep the head up'], mistakes: ['Forcing it'] },
  Calf_Stretch_Hands_Against_Wall: { cues: ['Back leg straight, heel pressed down', 'Lean into the wall until you feel the calf', 'Bend the back knee slightly to reach deeper'], mistakes: ['Back heel lifting'] },
  Worlds_Greatest_Stretch: { cues: ['Step into a long lunge, hand down inside the front foot', 'Drop the hips, then rotate and reach the other arm to the ceiling', 'Follow the hand with your eyes'], mistakes: ['Rushing; move slowly'] },
  Inchworm: { cues: ['Fold forward, hands to the floor (bend knees if needed)', 'Walk the hands out to a plank', 'Walk the feet in towards the hands'], mistakes: ['Hips sagging in the plank'] },
  Cat_Stretch: { cues: ['Hands under shoulders, knees under hips', 'Round the spine up as you breathe out', 'Arch and lift the chest as you breathe in'], mistakes: ['Moving only the neck'] },
  'app:pigeon': { cues: ['Front shin angled across, back leg long', 'Keep the hips square', 'Fold forward over the front leg to go deeper'], mistakes: ['Weight dumped onto one hip', 'Knee pain: back off or use a pillow'] },
  'app:doorway-chest': { cues: ['Forearm on the door frame, elbow at shoulder height', 'Step through gently until you feel the chest', 'Keep the shoulder down, away from your ear'], mistakes: ['Leaning too hard', 'Shoulder hunching up'] },
  'app:cobra': { cues: ['Hands under the shoulders, hips on the floor', 'Press up only as far as feels easy on the lower back', 'Shoulders down, chest forward'], mistakes: ['Locking the elbows and cranking the lower back'] },
};

/** General cues by movement pattern, for exercises without their own guide. */
const PATTERNS: [RegExp, string, Guide][] = [
  [/\b(bench press|press|pushup|push up|dip)\b/, 'presses', { cues: ['Set your shoulders back and down before the first rep', 'Lower under control; press without bouncing', 'Keep wrists stacked over elbows'], mistakes: ['Elbows flaring straight out', 'Cutting the range short'] }],
  [/\b(row|pulldown|pullup|chin|pull)\b/, 'pulls', { cues: ['Lead with the elbows, not the hands', 'Squeeze the shoulder blades at the end of each rep', 'Lower all the way for the stretch'], mistakes: ['Shrugging the shoulders up', 'Using body swing'] }],
  [/\b(curl)\b/, 'curls', { cues: ['Elbows stay still', 'Lift with the arm only, squeeze at the top', 'Lower slowly'], mistakes: ['Swinging the body', 'Elbows drifting forward'] }],
  [/\b(extension|kickback|skullcrusher|pushdown)\b/, 'extensions', { cues: ['Keep the upper arm still', 'Straighten fully and squeeze', 'Control the way back'], mistakes: ['Upper arm moving', 'Going too heavy for the elbows'] }],
  [/\b(raise|fly|flye|flyes)\b/, 'raises and flyes', { cues: ['Slight, fixed bend in the elbows', 'Smooth arc, no swinging', 'Lower slower than you lift'], mistakes: ['Shrugging', 'Momentum'] }],
  [/\b(squat|lunge|step up|split)\b/, 'squats and lunges', { cues: ['Knees track over the toes', 'Chest up, stomach braced', 'Push through the whole foot'], mistakes: ['Knees caving in', 'Heels lifting'] }],
  [/\b(deadlift|good morning|hinge|swing|hip thrust|bridge)\b/, 'hip hinges', { cues: ['Flat back the whole time', 'Move from the hips, not the lower back', 'Finish by squeezing the glutes'], mistakes: ['Rounding the back', 'Leaning back at the top'] }],
  [/\b(crunch|sit up|situp|twist|raise|plank|hold)\b/, 'core work', { cues: ['Brace like someone is about to poke your stomach', 'Move slowly', 'Breathe out on the hard part'], mistakes: ['Pulling on the neck', 'Lower back arching'] }],
];

const STRETCH: Guide = { cues: ['Ease in until you feel a gentle stretch, not pain', 'Breathe slowly and relax into it a little more on each breath out', 'Do both sides evenly'], mistakes: ['Bouncing', 'Forcing past discomfort'] };
const DYNAMIC: Guide = { cues: ['Start small and get bigger each rep', 'Smooth and controlled, never jerky', 'Stay within a comfortable range'], mistakes: ['Swinging hard from cold'] };

/** The guide for an exercise: its own if written, else general cues for its kind (with `general` naming the kind). */
export function guideFor(e: Exercise, dynamic = false): Guide | null {
  const own = G[e.id];
  if (own) return own;
  if (e.category === 'stretching' || e.origin === 'yoga') return { ...(dynamic ? DYNAMIC : STRETCH), general: dynamic ? 'moving stretches' : 'stretches' };
  if (e.category === 'cardio') return null;
  const name = normalize(e.name);
  const hit = PATTERNS.find(([re]) => re.test(name));
  return hit ? { ...hit[2], general: hit[1] } : null;
}

export const hasOwnGuide = (id: string) => !!G[id];

/** Splits "Tip:", "Caution:", "Note:" and "Variations:" sentences out of the steps. */
export function splitInstructions(steps: string[]): { steps: string[]; tips: string[] } {
  const out: string[] = [];
  const tips: string[] = [];
  for (const s of steps) {
    const m = /\b(tip|caution|note|variations?)\s*:\s*/i.exec(s);
    if (!m) {
      out.push(s);
      continue;
    }
    const before = s.slice(0, m.index).trim();
    const after = s.slice(m.index + m[0].length).trim();
    if (before) out.push(before);
    if (after) tips.push(`${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()}: ${after}`);
  }
  return { steps: out, tips };
}

/** A YouTube search for a good demo of this exercise or stretch. */
/** What to search YouTube for to find a demo of this exercise. */
export function demoQuery(e: Exercise): string {
  const kind = e.origin === 'yoga' ? 'yoga pose tutorial' : e.category === 'stretching' ? 'stretch how to' : 'proper form';
  return `${e.name} ${kind}`;
}

export function demoSearchUrl(e: Exercise): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(demoQuery(e))}`;
}

/** The video id in a YouTube link (watch, youtu.be, shorts, embed), or null. */
export function youtubeId(url: string): string | null {
  const m = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url.trim());
  return m ? m[1] : null;
}

/** Seconds from "t=90", "t=1m30s" or "start=90" in a YouTube link. */
export function youtubeStart(url: string): number | null {
  const m = /[?&#](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(\d+)?s?/.exec(url);
  if (!m) return null;
  const s = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return s > 0 ? s : null;
}
