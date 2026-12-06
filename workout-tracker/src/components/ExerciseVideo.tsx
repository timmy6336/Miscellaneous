// Demo videos: your own pinned YouTube video plays right here; with a YouTube
// API key one is found automatically; otherwise a YouTube search opens in an
// in-app browser.

import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { demoSearchUrl, youtubeId, youtubeStart } from '../data/formGuide';
import { useStore } from '../store';
import { shadow } from '../theme';
import { Exercise } from '../types';
import { FoundVideo, videosFor, YouTubeError } from '../youtube';
import { Button, Sheet } from './ui';

const APP_ORIGIN = 'https://replog.app';
const playerHtml = (src: string) =>
  `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style></head><body><iframe src="${src}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></body></html>`;

export const openDemo = (e: Exercise, pinned?: string | null) => WebBrowser.openBrowserAsync(pinned || demoSearchUrl(e)).catch(() => {});

export function ExerciseVideo({ exercise: e, flat }: { exercise: Exercise; /** Inside a sheet: no card or title. */ flat?: boolean }) {
  const { t, settings, updateSettings } = useStore();
  const pinned = settings.videos?.[e.id] ?? null;
  const id = pinned ? youtubeId(pinned) : null;
  const [pinning, setPinning] = useState(false);
  const [link, setLink] = useState('');

  const save = (url: string | null) => {
    const videos = { ...(settings.videos ?? {}) };
    if (url) videos[e.id] = url;
    else delete videos[e.id];
    updateSettings({ videos });
  };

  const startPin = async () => {
    const clip = await Clipboard.getStringAsync().catch(() => '');
    setLink(youtubeId(clip) ? clip.trim() : '');
    setPinning(true);
  };

  // Found automatically (with a key), when you haven't pinned your own.
  const key = settings.youtubeKey;
  const [found, setFound] = useState<FoundVideo[] | null>(null);
  const [pick, setPick] = useState(0);
  const [finding, setFinding] = useState(false);
  const [findError, setFindError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setFound(null);
    setPick(0);
    setFindError(null);
    if (pinned) return;
    (async () => {
      setFinding(!!key);
      try {
        const v = await videosFor(e, key);
        if (live) setFound(v);
      } catch (err) {
        if (live) setFindError(err instanceof YouTubeError ? err.message : 'Couldn’t reach YouTube.');
      } finally {
        if (live) setFinding(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [e.id, pinned, key]);
  const auto = !pinned && found?.length ? found[pick % found.length] : null;

  const start = pinned ? youtubeStart(pinned) : null;
  const playId = id ?? auto?.id ?? null;
  const embed = playId ? `https://www.youtube-nocookie.com/embed/${playId}?playsinline=1&rel=0&modestbranding=1&origin=${encodeURIComponent(APP_ORIGIN)}${start ? `&start=${start}` : ''}` : null;

  return (
    <View style={flat ? null : [styles.card, { backgroundColor: t.card }, shadow(t)]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: pinned || !flat ? 10 : 0 }}>
        {!flat ? <Text style={{ color: t.text, fontSize: 17, fontWeight: '800', flex: 1 }}>Watch it done</Text> : <View style={{ flex: 1 }} />}
        {pinned && (
          <Pressable onPress={() => Alert.alert('Remove your video?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => save(null) }])} hitSlop={8} accessibilityRole="button">
            <Text style={{ color: t.muted, fontSize: 13 }}>Remove</Text>
          </Pressable>
        )}
      </View>
      {embed &&
        (Platform.OS === 'web' ? (
          <View style={[styles.player, { backgroundColor: '#000' }]}>
            {/* react-native-webview has no web build; a plain iframe does the same job there. */}
            <iframe src={embed} style={{ width: '100%', height: '100%', border: 0 }} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
          </View>
        ) : (
          <View style={[styles.player, { backgroundColor: '#000' }]}>
            <WebView
              // YouTube refuses embeds that don't say which site/app they're on (error 153), so
              // the player sits in a tiny page with an https origin and a referrer policy.
              source={{ html: playerHtml(embed), baseUrl: APP_ORIGIN }}
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction
              javaScriptEnabled
              domStorageEnabled
              style={{ flex: 1, backgroundColor: '#000' }}
            />
          </View>
        ))}
      {finding && !embed && (
        <View style={[styles.player, { backgroundColor: t.inputBg, alignItems: 'center', justifyContent: 'center' }]}>
          <ActivityIndicator color={t.accent} />
          <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 6 }}>Finding a demo…</Text>
        </View>
      )}
      {auto && (
        <View style={{ marginTop: 8 }}>
          <Text style={{ color: t.text, fontSize: 13, fontWeight: '600' }} numberOfLines={2}>
            {auto.title}
          </Text>
          <Text style={{ color: t.muted, fontSize: 12 }}>
            {auto.channel} · found automatically{found!.length > 1 ? ` · ${(pick % found!.length) + 1} of ${found!.length}` : ''}
          </Text>
          <View style={{ flexDirection: 'row', gap: 16, marginTop: 6 }}>
            {found!.length > 1 && (
              <Pressable onPress={() => setPick(pick + 1)} hitSlop={8} accessibilityRole="button" style={styles.link}>
                <Ionicons name="play-skip-forward-outline" size={15} color={t.accent} />
                <Text style={{ color: t.accent, fontWeight: '600', fontSize: 13 }}>Another video</Text>
              </Pressable>
            )}
            <Pressable onPress={() => save(`https://youtu.be/${auto.id}`)} hitSlop={8} accessibilityRole="button" style={styles.link}>
              <Ionicons name="pin-outline" size={15} color={t.accent} />
              <Text style={{ color: t.accent, fontWeight: '600', fontSize: 13 }}>Keep this one</Text>
            </Pressable>
          </View>
        </View>
      )}
      {findError && <Text style={{ color: t.muted, fontSize: 12.5, marginBottom: 8 }}>{findError}</Text>}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: embed || finding ? 10 : 0 }}>
        <Pressable onPress={() => openDemo(e, pinned && !id ? pinned : null)} style={[styles.btn, { backgroundColor: t.accentSoft }]} accessibilityRole="button">
          <Ionicons name="logo-youtube" size={18} color={t.accent} />
          <Text style={{ color: t.accent, fontWeight: '700' }}>{pinned || auto ? 'Find other demos' : 'Watch a demo'}</Text>
        </Pressable>
        <Pressable onPress={startPin} style={[styles.btn, { backgroundColor: t.inputBg }]} accessibilityRole="button">
          <Ionicons name="pin-outline" size={18} color={t.text} />
          <Text style={{ color: t.text, fontWeight: '700' }}>{pinned ? 'Change video' : 'Pin a video'}</Text>
        </Pressable>
      </View>
      {!pinned && !auto && <Text style={{ color: t.faint, fontSize: 12, marginTop: 8 }}>Found a demo you like? Copy its link, tap Pin a video, and it’ll play here every time.</Text>}

      <Sheet t={t} visible={pinning} onClose={() => setPinning(false)} title="Pin a video">
        <Text style={{ color: t.muted, marginBottom: 8 }}>Paste a YouTube link (from Share → Copy link in the YouTube app).</Text>
        <TextInput
          value={link}
          onChangeText={setLink}
          placeholder="https://youtu.be/…"
          placeholderTextColor={t.faint}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={[styles.input, { backgroundColor: t.inputBg, color: t.text }]}
          accessibilityLabel="Video link"
        />
        {!!link && !youtubeId(link) && <Text style={{ color: t.error, marginTop: 6 }}>That isn’t a YouTube video link.</Text>}
        <Button
          t={t}
          icon="pin"
          label="Pin it"
          disabled={!youtubeId(link)}
          onPress={() => {
            save(link.trim());
            setPinning(false);
          }}
          style={{ marginTop: 12 }}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 16, marginTop: 14 },
  player: { width: '100%', aspectRatio: 16 / 9, borderRadius: 12, overflow: 'hidden' },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, paddingVertical: 11 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  input: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15 },
});
