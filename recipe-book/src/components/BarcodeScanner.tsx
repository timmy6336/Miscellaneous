// Full-screen camera that reports the first food barcode it sees.

import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function BarcodeScanner({ visible, onClose, onScanned }: { visible: boolean; onClose: () => void; onScanned: (code: string) => void }) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {visible && <Body onClose={onClose} onScanned={onScanned} />}
    </Modal>
  );
}

function Body({ onClose, onScanned }: { onClose: () => void; onScanned: (code: string) => void }) {
  const [perm, request] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const done = useRef(false);

  if (!perm) return <View style={styles.black} />;
  if (!perm.granted) {
    return (
      <SafeAreaView style={[styles.black, styles.center]}>
        <Ionicons name="camera-outline" size={48} color="#fff" />
        <Text style={styles.permTitle}>Camera access needed</Text>
        <Text style={styles.permText}>To scan barcodes the app needs your camera. Nothing is recorded or saved.</Text>
        <Pressable style={styles.permBtn} onPress={() => (perm.canAskAgain ? request() : Linking.openSettings())}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>{perm.canAskAgain ? 'Allow camera' : 'Open settings'}</Text>
        </Pressable>
        <Pressable onPress={onClose} style={{ marginTop: 18 }}>
          <Text style={{ color: '#ccc', fontSize: 15 }}>Cancel</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.black}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={({ data }) => {
          if (done.current || !data) return;
          done.current = true;
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          onScanned(data);
        }}
      />
      <SafeAreaView style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View style={styles.top}>
          <Pressable onPress={onClose} style={styles.roundBtn} accessibilityLabel="Close scanner">
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
          <Pressable onPress={() => setTorch((x) => !x)} style={styles.roundBtn} accessibilityLabel="Torch">
            <Ionicons name={torch ? 'flashlight' : 'flashlight-outline'} size={22} color="#fff" />
          </Pressable>
        </View>
        <View style={styles.center} pointerEvents="none">
          <View style={styles.frame} />
          <Text style={styles.hint}>Point at the barcode on the package</Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  black: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  top: { flexDirection: 'row', justifyContent: 'space-between', padding: 16 },
  roundBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  frame: { width: 280, height: 170, borderRadius: 22, borderWidth: 3, borderColor: '#fff' },
  hint: { color: '#fff', fontSize: 16, fontWeight: '600', marginTop: 18, textShadowColor: '#000', textShadowRadius: 6 },
  permTitle: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 14 },
  permText: { color: '#ccc', fontSize: 15, textAlign: 'center', marginTop: 8, lineHeight: 21 },
  permBtn: { backgroundColor: '#EC5B2C', borderRadius: 14, paddingHorizontal: 22, paddingVertical: 13, marginTop: 22 },
});
