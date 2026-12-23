import { Text, TextInput, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';

export function AuthField({
  label,
  placeholder,
  value,
  onChangeText,
  secureTextEntry = false,
  keyboardType = 'default',
  autoComplete = keyboardType === 'email-address' ? 'email' : undefined,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address';
  autoComplete?: 'email' | 'name' | 'current-password' | 'new-password';
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize={keyboardType === 'email-address' ? 'none' : 'sentences'}
        autoCorrect={false}
        autoComplete={autoComplete}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#8A958F"
        style={{
          minHeight: 54,
          borderRadius: 18,
          borderCurve: 'continuous',
          borderWidth: 1,
          borderColor: palette.line,
          backgroundColor: palette.white,
          color: palette.ink,
          paddingHorizontal: 16,
          fontSize: 15,
        }}
      />
    </View>
  );
}
