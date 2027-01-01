// src/screens/ProductDetailScreen.tsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { RouteProp, useRoute } from '@react-navigation/native';
import { ADD_TO_LIST_LABEL } from '../utils/productActions';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFavorite, useIsSignedOut, useUserActions } from '../context/UserContext';
import { useAccountRequest } from '../context/AccountRequestContext';
import Invitation from '../components/Invitation';
import { useTheme } from '../context/ThemeContext';
import AddToListSheet from '../components/AddToListSheet';
import StoreFollowButton from '../components/StoreFollowButton';
import ProductPrice from '../components/ProductPrice';
import HeartButton from '../components/HeartButton';
import ProductSizes from '../components/ProductSizes';
import ProductPhoto from '../components/ProductPhoto';
import { PRICE_DROPPED_LABEL, UNAVAILABLE_LABEL } from '../components/ProductCard';
import { formatAmount, hasPriceDropped, readCurrentPrice } from '../utils/priceDisplay';
import { FEED } from '../components/feedLayout';
import { RootStackParamList } from '../types';
import { formatTagLabel } from '../utils/searchFilters';
import { productPhotos } from '../utils/productImage';
import { storeLink } from '../utils/storeLink';
import { countShopNowTap } from '../lib/shopNowTaps';
import { pageReached } from '../utils/galleryReach';

/** The blurred backdrop shows no detail, so it asks for the smallest copy. */
const BACKDROP_WIDTH = 100;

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
  const { toggleFavorite, requireAccount } = useUserActions();
  const signedOut = useIsSignedOut();
  const [showListModal, setShowListModal] = useState(false);
  // The list sheet that the user asked for before they signed in.
  const { listSheetFor, setListSheetFor } = useAccountRequest();
  useEffect(() => {
    if (listSheetFor !== product.item_link) return;
    setListSheetFor(null);
    setShowListModal(true);
  }, [listSheetFor, product.item_link, setListSheetFor]);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const [reached, setReached] = useState(0);

  const images = productPhotos(product);
  // Only a product opened from favorites or a list has a saved price.
  const savedPrice =
    product.saved_price === undefined ? null : readCurrentPrice(product.saved_price);

  const handleImageReach = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement } = event.nativeEvent;
    const page = pageReached(contentOffset.x, layoutMeasurement.width);
    setReached(prev => Math.max(prev, page));
  }, []);

  const handleImageScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const width = event.nativeEvent.layoutMeasurement.width;
    const maxIndex = Math.max(images.length - 1, 0);
    const nextIndex = Math.max(0, Math.min(Math.round(event.nativeEvent.contentOffset.x / width), maxIndex));
    setActiveImageIndex(prev => (prev === nextIndex ? prev : nextIndex));
  }, [images.length]);

  const favorite = useIsFavorite(product.item_link);

  // A new window width moves every slide, so put the photo on show back in place
  // once the list has its new size.
  const listRef = useRef<FlatList<string>>(null);
  const realignPhotos = () => {
    listRef.current?.scrollToOffset({ offset: activeImageIndex * width, animated: false });
  };

  const showOpenLinkError = () => Alert.alert('Error', 'Failed to open link');

  const handleOpenLink = async () => {
    const link = storeLink(product.item_link);
    if (!link) {
      showOpenLinkError();
      return;
    }
    try {
      if (await Linking.canOpenURL(link)) {
        await Linking.openURL(link);
        // The catalog knows the product by its stored link, not the trimmed one.
        void countShopNowTap(product.item_link);
      } else {
        showOpenLinkError();
      }
    } catch (_error) {
      showOpenLinkError();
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
            testID="detail-gallery"
            onContentSizeChange={realignPhotos}
            data={images}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(imageUrl, index) => `${imageUrl}-${index}`}
            onMomentumScrollEnd={handleImageScroll}
            onScroll={handleImageReach}
            scrollEventThrottle={16}
            initialNumToRender={2}
            maxToRenderPerBatch={1}
            windowSize={3}
            getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
            renderItem={({ item: imageUrl, index }) => (
              <View style={[s.imageSlide, slideSize]}>
                {index <= reached + 1 ? (
                  <>
                    <View style={s.imageBackdropWrap} pointerEvents="none">
                      <ProductPhoto
                        link={imageUrl}
                        width={BACKDROP_WIDTH}
                        style={s.imageBackdrop}
                        contentFit="cover"
                        blurRadius={56}
                      />
                    </View>
                    <ProductPhoto
                      link={imageUrl}
                      width={width}
                      style={s.image}
                      contentFit="contain"
                    />
                  </>
                ) : null}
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
          {savedPrice !== null ? (
            <Text style={[s.itemName, { color: colors.textSecondary }]}>
              {`Price when saved: ${formatAmount(savedPrice)}`}
            </Text>
          ) : null}
          {hasPriceDropped(product) ? (
            <Text style={[s.itemName, s.priceDropped, { color: colors.text }]}>
              {PRICE_DROPPED_LABEL}
            </Text>
          ) : null}
          {product.unavailable ? (
            <Text style={[s.itemName, { color: colors.error }]}>{UNAVAILABLE_LABEL}</Text>
          ) : null}

          <ProductSizes itemLink={product.item_link} store={product.store} tags={product.tags} />

          <Pressable style={s.shopButton} onPress={handleOpenLink} accessibilityRole="link">
            <Text style={s.shopButtonText}>Shop now</Text>
            <Ionicons name="arrow-forward" size={18} color={colors.primaryText} />
          </Pressable>

          {/* Under "Shop now", so it never pushes the button off the screen. */}
          {signedOut ? (
            <Invitation
              place="sizes"
              text="Save your sizes to see what fits."
              action={{ kind: 'shoppingProfile' }}
              style={s.invitation}
            />
          ) : null}

          <View style={s.actionsSection}>
            <Pressable
              style={s.actionButton}
              onPress={() => {
                if (requireAccount({ kind: 'lists', product })) setShowListModal(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={ADD_TO_LIST_LABEL}
            >
              <Ionicons name="list-outline" size={20} color={colors.text} />
              <Text style={s.actionLabel}>{ADD_TO_LIST_LABEL}</Text>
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
      ...StyleSheet.absoluteFill,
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
    priceDropped: {
      fontWeight: '600',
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
    invitation: {
      marginTop: FEED.columnGap,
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
