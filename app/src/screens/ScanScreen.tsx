// Scan a food packet's barcode and add the product to the pantry.
// The camera only reads the number; the product comes from our own backend.

import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';

import * as api from '../api';
import type { FoodSuggestion } from '../api';
import { Card } from '../components/Card';
import { Notice } from '../components/Notice';
import { PrimaryButton } from '../components/PrimaryButton';
import { Screen } from '../components/Screen';
import { SecondaryButton } from '../components/SecondaryButton';
import { capitalise, foodDetail } from '../logic/recipes';
import { messageFrom } from '../state/AccountContext';
import { useTheme, type Theme } from '../theme';

/** What the screen is doing. Each kind carries only the data it needs. */
type Step =
  | { kind: 'scanning' }
  | { kind: 'looking_up' }
  | { kind: 'found'; food: FoodSuggestion }
  | { kind: 'not_found' }
  | { kind: 'added'; name: string }
  | { kind: 'failed'; message: string };

export function ScanScreen() {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const [permission, askPermission] = useCameraPermissions();
  const [step, setStep] = useState<Step>({ kind: 'scanning' });
  const [saving, setSaving] = useState(false);
  // The camera reports the same barcode many times a second. A ref changes
  // straight away (state waits for the next redraw), so only the first counts.
  const busy = useRef(false);

  async function onScan(barcode: string) {
    if (busy.current) return;
    busy.current = true;
    setStep({ kind: 'looking_up' });
    try {
      const food = await api.findByBarcode(barcode);
      setStep(food ? { kind: 'found', food } : { kind: 'not_found' });
    } catch (e) {
      setStep({ kind: 'failed', message: messageFrom(e) });
    }
  }

  async function onAdd(food: FoodSuggestion) {
    setSaving(true);
    try {
      await api.addPantryItem(food.food_id, food.name);
      setStep({ kind: 'added', name: food.name });
    } catch (e) {
      setStep({ kind: 'failed', message: messageFrom(e) });
    } finally {
      setSaving(false);
    }
  }

  function scanAgain() {
    busy.current = false;
    setStep({ kind: 'scanning' });
  }

  function content() {
    if (!permission) return <ActivityIndicator color={theme.colors.primary} />; // still asking the phone
    if (!permission.granted) {
      return permission.canAskAgain ? (
        <Notice
          text="To scan barcodes, EATOFALL needs to use your camera. It takes no photos."
          actionLabel="Allow camera"
          onAction={() => void askPermission()}
        />
      ) : (
        <Notice
          text="The camera is turned off for EATOFALL. Turn it on in your phone’s settings to scan barcodes."
          actionLabel="Open settings"
          onAction={() => void Linking.openSettings()}
        />
      );
    }

    switch (step.kind) {
      case 'scanning':
        return (
          <>
            <View style={styles.frame}>
              <CameraView
                style={styles.camera}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a'] }}
                onBarcodeScanned={({ data }) => void onScan(data)}
                accessibilityLabel="Camera view"
              />
            </View>
            <Text style={styles.body}>Point the camera at the barcode on the packet.</Text>
          </>
        );
      case 'looking_up':
        return <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Looking up the product" />;
      case 'found':
        return (
          <>
            <Card title={capitalise(step.food.name)}>
              <Text style={styles.detail}>{foodDetail(step.food)}</Text>
              <Text style={styles.body}>If that doesn’t match the packet, search for the plain food instead.</Text>
            </Card>
            <PrimaryButton label="Add to pantry" onPress={() => void onAdd(step.food)} disabled={saving} />
            <SecondaryButton label="Scan another" onPress={scanAgain} />
          </>
        );
      case 'added':
        return (
          <>
            <Notice text={`${capitalise(step.name)} is in your pantry.`} />
            <PrimaryButton label="Scan another" onPress={scanAgain} />
            <SecondaryButton label="Done" onPress={() => router.back()} />
          </>
        );
      case 'not_found':
        return (
          <>
            <Notice text="We don’t have that product. Search for it by name, or add the plain food instead (“greek yoghurt”)." />
            <PrimaryButton label="Search by name" onPress={() => router.back()} />
            <SecondaryButton label="Scan another" onPress={scanAgain} />
          </>
        );
      case 'failed':
        return <Notice kind="error" text={step.message} actionLabel="Try again" onAction={scanAgain} />;
    }
  }

  return (
    <Screen title="Scan a barcode" back>
      {content()}
    </Screen>
  );
}

function makeStyles({ colors, typography, radius }: Theme) {
  return StyleSheet.create({
    // The frame clips the camera picture to rounded corners
    frame: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surfaceVariant },
    camera: { width: '100%', aspectRatio: 1 },
    body: { ...typography.body, color: colors.onBackground },
    detail: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
