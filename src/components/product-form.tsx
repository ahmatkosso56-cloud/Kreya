import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { productCategories } from '@/data/product-categories';
import { CreatorProduct, CreatorProductInput, ProductAttachment } from '@/types/creator-product';
import { generateAiContent } from '@/utils/ai-generator';
import { persistLocalFile } from '@/utils/persist-file';
import { showMessage } from '@/utils/confirm';

function Field({
  label,
  placeholder,
  value,
  onChangeText,
  multiline = false,
  keyboardType,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#8A958F"
        multiline={multiline}
        keyboardType={keyboardType}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={{
          minHeight: multiline ? 120 : 54,
          borderRadius: 18,
          borderCurve: 'continuous',
          borderWidth: 1,
          borderColor: palette.line,
          backgroundColor: palette.white,
          color: palette.ink,
          paddingHorizontal: 16,
          paddingVertical: multiline ? 15 : 0,
          fontSize: 15,
        }}
      />
    </View>
  );
}

function readableSize(size: number | null) {
  if (!size) return 'Taille inconnue';
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} Ko`;
  return `${(size / (1024 * 1024)).toFixed(1)} Mo`;
}

export function ProductForm({
  initialProduct,
  submitLabel,
  onSave,
}: {
  initialProduct?: CreatorProduct;
  submitLabel: string;
  onSave: (input: CreatorProductInput) => void | Promise<void>;
}) {
  const [title, setTitle] = useState(initialProduct?.title ?? '');
  const [description, setDescription] = useState(initialProduct?.description ?? '');
  const [category, setCategory] = useState(initialProduct?.category ?? 'business');
  const [price, setPrice] = useState(initialProduct?.price ? String(initialProduct.price) : '');
  const [isFree, setIsFree] = useState(initialProduct?.isFree ?? false);
  const [coverUri, setCoverUri] = useState<string | null>(initialProduct?.coverUri ?? null);
  const [attachment, setAttachment] = useState<ProductAttachment | null>(initialProduct?.attachment ?? null);
  const [isPicking, setIsPicking] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const canSave = title.trim().length >= 3 && description.trim().length >= 10 && (isFree || (/^\d+$/.test(price.trim()) && Number(price) > 0));

  async function pickCover() {
    setIsPicking(true);
    try {
      if (process.env.EXPO_OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          showMessage('Permission nécessaire', 'Autorise Kreya à accéder à tes photos pour choisir une couverture.');
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [3, 2],
        quality: 0.8,
        base64: process.env.EXPO_OS === 'web',
      });
      if (result.canceled || !result.assets[0]) return;

      const asset = result.assets[0];
      const selectedUri =
        process.env.EXPO_OS === 'web' && asset.base64
          ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`
          : persistLocalFile(asset.uri, asset.fileName ?? 'couverture.jpg', 'covers');
      setCoverUri(selectedUri);
    } catch {
      showMessage('Image non ajoutée', 'Kreya n’a pas pu conserver cette image. Essaie avec une autre photo.');
    } finally {
      setIsPicking(false);
    }
  }

  async function pickAttachment() {
    setIsPicking(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'application/zip', 'application/x-zip-compressed'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets[0]) return;

      const asset = result.assets[0];
      setAttachment({
        name: asset.name,
        uri: persistLocalFile(asset.uri, asset.name, 'products'),
        mimeType: asset.mimeType ?? null,
        size: asset.size ?? null,
      });
    } catch {
      showMessage('Fichier non ajouté', 'Le fichier n’a pas pu être importé. Utilise un PDF ou un fichier ZIP.');
    } finally {
      setIsPicking(false);
    }
  }

  async function submit() {
    if (!canSave) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await onSave({ title: title.trim(), description: description.trim(), category, price: isFree ? 0 : Number(price), isFree, coverUri, attachment });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Enregistrement impossible. Réessaie plus tard.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, paddingBottom: 42, gap: 24 }}>
      <View style={{ gap: 7 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 28, lineHeight: 34, fontWeight: '900' }}>
          {initialProduct ? 'Améliore ton produit' : 'Donne vie à ton idée'}
        </Text>
        <Text selectable style={{ color: palette.muted, fontSize: 15, lineHeight: 22 }}>
          Les informations et les fichiers seront synchronisés avec ton espace Kreya.
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={pickCover}
        disabled={isPicking}
        style={{
          minHeight: 180,
          borderRadius: 24,
          borderCurve: 'continuous',
          borderWidth: coverUri ? 0 : 1.5,
          borderStyle: 'dashed',
          borderColor: '#C9C4B9',
          backgroundColor: palette.sand,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          overflow: 'hidden',
        }}>
        {coverUri ? (
          <>
            <Image source={{ uri: coverUri }} contentFit="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} />
            <View style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, backgroundColor: 'rgba(24,37,31,0.78)' }}>
              <Text style={{ color: palette.white, fontWeight: '900' }}>Changer la couverture</Text>
            </View>
          </>
        ) : (
          <>
            <Text style={{ fontSize: 30 }}>＋</Text>
            <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>
              Ajouter une image de couverture
            </Text>
            <Text selectable style={{ color: palette.muted, fontSize: 12 }}>
              JPG ou PNG · format 3:2 recommandé
            </Text>
          </>
        )}
      </Pressable>

      <Field label="Titre du produit" placeholder="Ex. Maîtriser Canva en 7 jours" value={title} onChangeText={setTitle} />
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (!title.trim()) {
            showMessage('Ajoute d’abord un titre', 'Le titre aide l’assistant à proposer une description pertinente.');
            return;
          }
          setDescription(generateAiContent('description', title, 'warm'));
        }}
        style={{ minHeight: 48, borderRadius: 16, backgroundColor: '#EEEAFB', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#584AB7', fontWeight: '900' }}>✦ Proposer une description</Text>
      </Pressable>
      <Field
        label="Description"
        placeholder="Explique clairement le résultat que ton client va obtenir…"
        value={description}
        onChangeText={setDescription}
        multiline
      />

      <View style={{ gap: 10 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>Catégorie</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {productCategories.map((item) => {
            const selected = item.id === category;
            return <Pressable key={item.id} onPress={() => setCategory(item.id)} style={{ paddingHorizontal: 13, paddingVertical: 10, borderRadius: 99, backgroundColor: selected ? palette.green : palette.white, borderWidth: 1, borderColor: selected ? palette.green : palette.line }}><Text style={{ color: selected ? palette.white : palette.ink, fontWeight: '800', fontSize: 12 }}>{item.label}</Text></Pressable>;
          })}
        </ScrollView>
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          padding: 16,
          borderRadius: 18,
          backgroundColor: palette.white,
          borderWidth: 1,
          borderColor: palette.line,
        }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>Produit gratuit</Text>
          <Text selectable style={{ color: palette.muted, fontSize: 12 }}>Idéal pour collecter des prospects.</Text>
        </View>
        <Switch
          accessibilityLabel="Produit gratuit"
          value={isFree}
          onValueChange={setIsFree}
          trackColor={{ false: '#CBCFCB', true: palette.mint }}
          thumbColor={isFree ? palette.green : palette.white}
        />
      </View>

      {!isFree ? (
        <Field label="Prix" placeholder="Ex. 12500" value={price} onChangeText={setPrice} keyboardType="numeric" />
      ) : null}

      <View style={{ gap: 8 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>Fichier du produit</Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            borderRadius: 18,
            backgroundColor: attachment ? palette.greenSoft : palette.white,
            borderWidth: 1,
            borderColor: attachment ? palette.mint : palette.line,
          }}>
          <Pressable
            accessibilityRole="button"
            onPress={pickAttachment}
            disabled={isPicking}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
            <Text style={{ fontSize: 24 }}>{attachment ? '✓' : '＋'}</Text>
            <View style={{ flex: 1, gap: 3 }}>
              <Text selectable numberOfLines={1} style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>
                {attachment?.name ?? 'Ajouter un PDF ou ZIP'}
              </Text>
              <Text selectable style={{ color: palette.muted, fontSize: 12 }}>
                {attachment ? readableSize(attachment.size) : 'Le fichier sera copié dans l’espace Kreya.'}
              </Text>
            </View>
          </Pressable>
          {attachment ? (
            <Pressable accessibilityRole="button" onPress={() => setAttachment(null)} hitSlop={10} style={{ padding: 16 }}>
              <Text style={{ color: palette.danger, fontWeight: '900' }}>Retirer</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <PrimaryButton label={isPicking ? 'Importation…' : isSaving ? 'Synchronisation…' : submitLabel} onPress={() => void submit()} disabled={!canSave || isPicking || isSaving} />
        {saveError ? (
          <View accessibilityRole="alert" style={{ borderRadius: 14, backgroundColor: '#FDE8E5', padding: 12 }}>
            <Text selectable style={{ color: palette.danger, textAlign: 'center', fontSize: 13, fontWeight: '800', lineHeight: 18 }}>
              {saveError}
            </Text>
          </View>
        ) : null}
        <Text selectable style={{ textAlign: 'center', color: palette.muted, fontSize: 12, lineHeight: 18 }}>
          Rien ne sera publié sans ta validation finale.
        </Text>
      </View>
    </ScrollView>
  );
}
