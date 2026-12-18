import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Image, ScrollView, Dimensions, FlatList, Modal } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useAppNavigation } from "@/hooks/use-app-navigation";
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthStackParamList } from '@/navigation/types';
import { TitleText } from '@/components/title-text';
import { ArrowRight, Menu, X } from 'lucide-react-native';
import { MenuModal } from '@/components/shared/menu-modal';
import { ImageBackground } from '@/components/ui/image-background';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

const { width } = Dimensions.get('window');

const CAROUSEL_IMAGES = [
  'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?q=80&w=2069&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1517849845537-4d257902454a?q=80&w=2035&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1587300003388-59208cc962cb?q=80&w=2070&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1529472119196-cb724127a98e?q=80&w=1972&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?q=80&w=2069&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1518717758536-85ae29035b6d?q=80&w=2070&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?q=80&w=1988&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1583337130417-3346a1be7dee?q=80&w=2068&auto=format&fit=crop',
];

export default function WelcomeScreen({ navigation }: Props) {
  const { rootNavigation } = useAppNavigation();
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuVisible, setMenuVisible] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      if (activeIndex === CAROUSEL_IMAGES.length - 1) {
        flatListRef.current?.scrollToIndex({ index: 0, animated: true });
        setActiveIndex(0);
      } else {
        flatListRef.current?.scrollToIndex({ index: activeIndex + 1, animated: true });
        setActiveIndex(activeIndex + 1);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [activeIndex]);

  const renderItem = ({ item }: { item: string }) => (
    <View className="items-center justify-center" style={{ width: width - 48 }}>
      <View className="bg-white p-3 shadow-lg rotate-1" style={{ transform: [{ rotate: '-2deg' }] }}>
        <ExpoImage
          source={{ uri: item }}
          style={{ width: 256, height: 256 }}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={item}
          transition={150}
        />
      </View>
    </View>
  );

  return (
    <ImageBackground>
      <SafeAreaView className="flex-1" >
        <MenuModal
          visible={menuVisible}
          onClose={() => setMenuVisible(false)}
          isAuthenticated={false}
        />

        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1, justifyContent: 'space-between' }}>
          
          {/* Header Logo & Menu Button */}
          <View className="flex-row items-center justify-between mb-8">
             <View className="flex-row items-center gap-2">
               <Image 
                 source={require('../../../assets/logo.png')} 
                 className="h-14 w-14"
                 resizeMode="contain"
               />
             </View>
             <TouchableOpacity className="items-center rounded-xl bg-primary py-3 px-5"
              onPress={() => rootNavigation.navigate("PetsRoom")}>
              <Text className="text-white font-semibold">Pets Room</Text>
            </TouchableOpacity>
            <TouchableOpacity
               className="p-2 bg-white/80 rounded-lg border border-gray-200"
               onPress={() => setMenuVisible(true)}
             >
               <Menu size={24} color="#4b3672" />
             </TouchableOpacity>
          </View>

          {/* Content */}
          <View className="flex-1 items-center justify-center">
            <TitleText classN="text-center mb-6 leading-tight" fontSize={32}>
              A happier, more connected life for your pets
            </TitleText>

            <Text className="text-lightSeaGreen text-center text-2xl font-medium px-4 leading-8 mb-4">
              Connect with local pet parents, schedule playdates, and help shelters with every tap.
            </Text>

            <TouchableOpacity
                className="bg-primary py-2 px-9 rounded-md items-center flex-row justify-center shadow-sm gap-2 mt-2"
                onPress={() => navigation.navigate('SignUp')}
              >
              <Text className="text-white text-md font-semibold">
                Join the Community Today
              </Text>
              <ArrowRight size={16} color="white" />
            </TouchableOpacity>

            <TouchableOpacity className="bg-white/80 flex-row items-center justify-center space-x-2 mt-4 border border-solid rounded-md border-primary py-2 px-8 mb-6" onPress={() => navigation.navigate('SignIn')}>
              <Text className="text-gray-500 text-md">Already have an account?</Text>
              <Text className="text-primary font-semibold text-md ml-2">Sign In</Text>
            </TouchableOpacity>

            <View className="flex-row space-x-2 gap-2 mb-4">
              <TouchableOpacity
                className="flex-1 bg-white/80 py-2 rounded-xl items-center border border-gray-200 shadow-sm "
                onPress={() => navigation.navigate('ForumStack')}
              >
                <Text className="text-primaryMuted text-base font-medium ">
                  Browse Forum
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                className="flex-1 bg-white/80 py-2 rounded-xl items-center border border-gray-200 shadow-sm "
                onPress={() => navigation.navigate('PetStack')}
              >
                <Text className="text-primaryMuted text-base font-medium ">
                  Pet Leaderboard
                </Text>
              </TouchableOpacity>
            </View>

            {/* Community Section - Carousel */}
            <View className="w-full items-center mb-10">
              <TitleText classN="text-center text-3xl text-primary" fontSize={28}>
                PETWRK WON'T BE SPECIAL WITHOUT YOU!
              </TitleText>
              
              <View className="h-80 w-full mb-2">
                <FlatList
                  ref={flatListRef}
                  data={CAROUSEL_IMAGES}
                  renderItem={renderItem}
                  keyExtractor={(_, index) => index.toString()}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={(event) => {
                    const index = Math.floor(event.nativeEvent.contentOffset.x / (width - 48));
                    setActiveIndex(index);
                  }}
                />
              </View>

              {/* Pagination Dots */}
              <View className="flex-row justify-center space-x-2 mb-6 gap-1">
                {CAROUSEL_IMAGES.map((_, index) => (
                  <View
                    key={index}
                    className={`a w-2.5 h-2.5 rounded-full ${
                      index === activeIndex ? 'bg-primary w-6' : 'bg-lightSeaGreen/30'
                    }`}
                  />
                ))}
              </View>

              <Text className="text-center text-lightSeaGreen text-3xl font-medium max-w-xs mb-10">
                We can build the app, but only <Text className="text-lightSeaGreen font-luckyBones">YOU</Text> can build the community
              </Text>

              {/* As Featured In Section */}
              <View className="w-full items-center mb-10">
                <Text className='text-center text-5xl text-primaryMuted/70 mb-8 font-luckyBones w-full'>As Featured In</Text>
                <View className="items-center space-y-8 opacity-60 gap-10 mt-4">
                    <Image
                      // style={{ aspectRatio: 2 }}
                      source={require("../../../assets/shaw-local-gray.png")}
                      className=" mx-auto w-60 h-10"
                    />
                    <Image
                      source={require("../../../assets/webbm-gray.png")}
                      className=" mx-auto w-60 h-32"
                    />
                    <Image
                      source={require("../../../assets/chicago-tribune-gray.png")}
                      className=" mx-auto w-80 h-20"
                    />
                    <Image
                      source={require("../../../assets/bringfido-gray.png")}
                      className=" mx-auto w-52 h-10"
                    /> 
                </View>
              </View>
            </View>
          </View>
          {/* Why Join Now Section */}
          <View className="w-full items-center mb-6">
            <View className="flex-row items-center mb-6">
              <Text className="text-3xl mr-2">
                🎉 <Text className='text-center text-3xl text-primaryMuted font-luckyBones w-full'>Why Join Now?</Text></Text>
            </View>

            <View className="space-y-4 w-full px-4 justify-center">
              <View className="flex-row items-start">
                <Text className="text-primaryMuted/70 text-center text-xl flex-1 font-semibold">• Be part of the first wave shaping our community</Text>
              </View>
              <View className="flex-row items-start">
                <Text className="text-primaryMuted/70 text-center text-xl flex-1 font-semibold">• Share stories and advice with passionate pet owners</Text>
              </View>
              <View className="flex-row items-start">
                <Text className="text-primaryMuted/70 text-center text-xl flex-1 font-semibold">• Make real-world friendships that start online</Text>
              </View>
              <View className="flex-row items-start">
                <Text className="text-primaryMuted/70 text-center text-xl flex-1 font-semibold">• Get exclusive early access to Pet Match</Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </ImageBackground>
  );
}
