// src/screens/ProductDetailScreen.tsx
import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Pressable,
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Linking,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { Text } from '../components/AppText';
import { Image } from 'expo-image';
import { RouteProp, useRoute } from '@react-navigation/native';
import { ADD_TO_LIST_LABEL, OPEN_IN_STORE_LABEL } from '../utils/productActions';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import AddToListSheet from '../components/AddToListSheet';
import StoreFollowButton from '../components/StoreFollowButton';
import ProductPrice from '../components/ProductPrice';
import HeartButton from '../components/HeartButton';
import { FEED } from '../components/feedLayout';
import { RootStackParamList } from '../types';
import { formatTagLabel } from '../utils/searchFilters';

type ProductDetailRouteProp = RouteProp<RootStackParamList, 'ProductDetail'>;

const ProductDetailScreen = () => {
  const route = useRoute<ProductDetailRouteProp>();
  const { product } = route.params;
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  // The same 4:5 shape as the large photos on Home.
  const slideSize = { width, height: Math.round(width * 1.25) };
  const insets = useSafeAreaInsets();
  const s = makeStyles(colors);
  const { isFavorite, toggleFavorite } = useUser();
  const [showListModal, setShowListModal] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const productImages = (product.item_image_links?.filter(Boolean)?.length
    ? product.item_image_links.filter(Boolean)
    : [product.item_image_link]).filter(Boolean);
  const images = productImages.length > 0
    ? productImages
    : ['https://via.placeholder.com/800x800?text=No+Image'];

  const handleImageScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const width = event.nativeEvent.layoutMeasurement.width;
    const maxIndex = Math.max(images.length - 1, 0);
    const nextIndex = Math.max(0, Math.min(Math.round(event.nativeEvent.contentOffset.x / width), maxIndex));
    setActiveImageIndex(prev => (prev === nextIndex ? prev : nextIndex));
  }, [images.length]);

  const favorite = isFavorite(product);

  // A new window width moves every slide, so put the photo on show back in place
  // once the list has its new size.
  const listRef = useRef<FlatList<string>>(null);
  const realignPhotos = () => {
    listRef.current?.scrollToOffset({ offset: activeImageIndex * width, animated: false });
  };

  const handleOpenLink = async () => {
    try {
      const canOpen = await Linking.canOpenURL(product.item_link);
      if (canOpen) {
        await Linking.openURL(product.item_link);
      }
    } catch (_error) {
      Alert.alert('Error', 'Failed to open link');
    }
  };

  return (
    <View style={s.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
      >
        <View style={[s.imageContainer, { height: slideSize.height }]}>
          <FlatList
            ref={listRef}
            onContentSizeChange={realignPhotos}
            data={images}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(imageUrl, index) => `${imageUrl}-${index}`}
            onMomentumScrollEnd={handleImageScroll}
            renderItem={({ item: imageUrl }) => (
              <View style={[s.imageSlide, slideSize]}>
                <View style={s.imageBackdropWrap} pointerEvents="none">
                  <Image
                    source={{ uri: imageUrl }}
                    style={s.imageBackdrop}
                    contentFit="cover"
                    blurRadius={56}
                  />
                </View>
                <Image
                  source={{ uri: imageUrl }}
                  style={s.image}
                  contentFit="contain"
                />
              </View>
            )}
          />
          {images.length > 1 ? (
            <View style={s.pagination}>
              {images.map((_, index) => (
                <View
                  key={`image-dot-${index}`}
                  style={[s.dot, index === activeImageIndex ? s.dotActive : null]}
                />
              ))}
            </View>
          ) : null}
          <View style={s.heart}>
            <HeartButton favorite={favorite} onPress={() => toggleFavorite(product)} />
          </View>
        </View>

        <View style={[s.content, { paddingBottom: FEED.groupGap + insets.bottom }]}>
          <StoreFollowButton store={product.store} color={colors.textSecondary} />
          <Text style={[s.itemName, { color: colors.text }]}>{product.item_name}</Text>
          <ProductPrice product={product} color={colors.text} secondaryColor={colors.textSecondary} />

          <Pressable style={s.shopButton} onPress={handleOpenLink} accessibilityRole="link">
            <Text style={s.shopButtonText}>Shop now</Text>
            <Ionicons name="arrow-forward" size={18} color={colors.primaryText} />
          </Pressable>

          <View style={s.actionsSection}>
            <Pressable
              style={s.actionButton}
              onPress={() => setShowListModal(true)}
              accessibilityRole="button"
              accessibilityLabel={ADD_TO_LIST_LABEL}
            >
              <Ionicons name="list-outline" size={20} color={colors.text} />
              <Text style={s.actionLabel}>{ADD_TO_LIST_LABEL}</Text>
            </Pressable>

            <Pressable
              style={s.actionButton}
              onPress={handleOpenLink}
              accessibilityRole="link"
              accessibilityLabel={OPEN_IN_STORE_LABEL}
            >
              <Ionicons name="storefront-outline" size={20} color={colors.text} />
              <Text style={s.actionLabel}>{OPEN_IN_STORE_LABEL}</Text>
            </Pressable>
          </View>

          <View style={s.tagsContainer}>
            {product.tags.map((tag, index) => (
              <View key={index} style={s.tag}>
                <Text style={s.tagText}>{formatTagLabel(tag)}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      <AddToListSheet
        product={product}
        visible={showListModal}
        onClose={() => setShowListModal(false)}
      />
    </View>
  );
};

const makeStyles = (colors: ReturnType<typeof import('../context/ThemeContext').useTheme>['colors']) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    imageContainer: {
      width: '100%',
      position: 'relative',
      backgroundColor: colors.surface,
    },
    imageSlide: {
      overflow: 'hidden',
    },
    imageBackdropWrap: {
      ...StyleSheet.absoluteFillObject,
      overflow: 'hidden',
    },
    imageBackdrop: {
      width: '100%',
      height: '100%',
      transform: [{ scale: 1.18 }],
    },
    image: {
      width: '100%',
      height: '100%',
    },
    pagination: {
      position: 'absolute',
      bottom: 16,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: 'rgba(0,0,0,0.3)',
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 12,
      borderCurve: 'continuous',
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: 'rgba(255,255,255,0.45)',
    },
    dotActive: { backgroundColor: colors.inverseText },
    heart: {
      position: 'absolute',
      top: FEED.sidePad - 7,
      right: FEED.sidePad - 7,
      width: 44,
      height: 44,
    },
    content: {
      paddingHorizontal: FEED.sidePad,
      paddingTop: FEED.textTopGap,
    },
    itemName: {
      fontSize: 15,
      lineHeight: 20,
    },
    shopButton: {
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
      paddingVertical: 12,
      paddingHorizontal: FEED.sidePad,
      marginTop: FEED.sidePad,
      borderRadius: 8,
      borderCurve: 'continuous',
      gap: 8,
    },
    shopButtonText: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.primaryText,
    },
    actionsSection: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: FEED.columnGap,
      marginTop: FEED.columnGap,
    },
    actionButton: {
      flexGrow: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
      paddingVertical: 8,
      paddingHorizontal: 12,
      gap: 8,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      borderCurve: 'continuous',
    },
    actionLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    tagsContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: FEED.groupGap,
    },
    tag: {
      backgroundColor: colors.surface,
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 16,
      borderCurve: 'continuous',
    },
    tagText: {
      fontSize: 13,
      color: colors.textSecondary,
      fontWeight: '500',
    },
  });

export default ProductDetailScreen;
