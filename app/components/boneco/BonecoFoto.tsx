import { useMemo, type ReactNode } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

/**
 * The boneco's face photo — the PNG the editor captured on the last Salvar
 * (a data URI kept on the device, lib/boneco/store.ts), drawn round, with
 * an optional ring around it (inside `size`). With no photo it draws
 * `children` instead (the Emblema, an icon…), so a caller never branches.
 */
export function BonecoFoto({
  foto,
  size,
  ringColor,
  ringWidth = 0,
  style,
  accessibilityLabel,
  children,
}: {
  foto: string | null;
  size: number;
  ringColor?: string;
  ringWidth?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  children?: ReactNode;
}) {
  // One source object per photo: a new object on every render would make
  // the image reconsider a ~100 KB URI for nothing.
  const source = useMemo(() => (foto ? { uri: foto } : null), [foto]);
  if (!source) return <>{children}</>;
  const ring = ringColor ? ringWidth : 0;
  const inner = size - ring * 2;
  return (
    <View
      style={[
        styles.clip,
        { width: size, height: size, borderRadius: size / 2 },
        ring > 0 && { borderWidth: ring, borderColor: ringColor },
        style,
      ]}
      accessible={accessibilityLabel != null}
      accessibilityRole={accessibilityLabel != null ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
    >
      <Image
        source={source}
        style={{ width: inner, height: inner, borderRadius: inner / 2 }}
        resizeMode="cover"
        fadeDuration={0}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
