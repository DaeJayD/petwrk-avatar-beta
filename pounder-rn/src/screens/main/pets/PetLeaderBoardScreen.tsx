import React, { useCallback, useMemo, useRef, useState } from "react";
import { View, FlatList, Text, TouchableOpacity, ListRenderItem } from "react-native";
import { useAuth } from "@/providers/AuthProvider";
import { LeaderboardPet, PetLeaderboardTimeframe } from "@/types";
import { SafeAreaView } from "react-native-safe-area-context";
import { TERMS_OF_USE_AGREEMENT, TermsModal } from "@/components/shared/terms-of-use-modal";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PetLeaderboardLoadingSkeleton } from "@/components/modules/pet-leaderboard/pet-leaderboard-loading-skeleton";
import { PetLeaderboardHero } from "@/components/modules/pet-leaderboard/pet-leaderboard-hero";
import { LeaderboardFilterHeader } from "@/components/modules/pet-leaderboard/leaderboard-filter-header";
import { DonationInfoModal } from "@/components/modules/pet-leaderboard/donation-info-modal";
import { useAppNavigation } from "@/hooks/use-app-navigation";
import { useLeaderboardPets } from "@/api/pets";
import { PetLeaderboardCard } from "@/components/modules/pet-leaderboard/pet-leaderboard-grid/pet-leaderboard-card";
import { PetLeaderboardPagination } from "@/components/modules/pet-leaderboard/pet-leaderboard-pagination";
import { ImageBackground } from "@/components/ui/image-background";
import { MatchBanner } from "@/components/shared/match-banner";

interface LeaderboardFilters {
  timeframe?: PetLeaderboardTimeframe;
  petType: string[];
}

type PetLeaderboardItem =
  | {
      type: "header";
      title: string;
    }
  | {
      type: "pet";
      data: LeaderboardPet;
    }
  | {
      type: "empty";
      data: [];
    }
  | {
      type: "error";
      data: [];
    };

// Cached across navigations so we don't re-hit AsyncStorage on every focus
// once the user has accepted. Resets on app cold start.
let cachedTermsAccepted = false;

export default function PetLeaderBoardScreen() {
  const { isAuthenticated, isLoading } = useAuth();
  const [showTerms, setShowTerms] = useState(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const limit = 12;
  const offset = (currentPage - 1) * limit;
  const flatListRef = useRef<FlatList>(null);
  const { authNavigation: navigation, rootNavigation } = useAppNavigation();
  const [filters, setFilters] = useState<LeaderboardFilters>({
    timeframe: "",
    petType: [],
  });
  const [committedSearch, setCommittedSearch] = useState("");

  const {
    data: petsData,
    isLoading: petsLoading,
    error,
    refetch,
  } = useLeaderboardPets({
    offset,
    limit,
    upvoted_within: filters.timeframe,
    pettype: filters.petType,
    search: committedSearch || undefined,
  });

  const handleSearchChange = useCallback((t: string) => {
    setCommittedSearch(t);
    setCurrentPage(1);
  }, []);

  const handleTimeframeChange = useCallback(
    (t: PetLeaderboardTimeframe) => {
      setFilters((prev) => ({
        ...prev,
        timeframe: t,
      }));

      setCurrentPage(1);
    },
    []
  );

  const handleClearFilters = useCallback(
    () => {
      setFilters({
        timeframe: "",
        petType: []
      });

      setCurrentPage(1);
    },
    []
  );

  const handlePageChange = useCallback((page: number) => {
    setCurrentPage(page);
    flatListRef.current?.scrollToOffset({
      offset: 0,
      animated: false,
    });
  }, []);

  const handleFilterTypesChange = useCallback((newTypes: string[]) => {
    setFilters((prev) => ({ ...prev, petType: newTypes }));
    setCurrentPage(1);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (cachedTermsAccepted) {
        setShowTerms(false);
        return;
      }
      const checkTerms = async () => {
        try {
          const accepted = await AsyncStorage.getItem(TERMS_OF_USE_AGREEMENT);
          if (accepted === "true") {
            cachedTermsAccepted = true;
            setShowTerms(false);
          } else {
            setShowTerms(true);
          }
        } catch (error) {
          console.error("Failed to load terms status", error);
          setShowTerms(true);
        }
      };

      checkTerms();
    }, []));

  const onAccept = async () => {
    await AsyncStorage.setItem(TERMS_OF_USE_AGREEMENT, "true");
    cachedTermsAccepted = true;
    setShowTerms(false);
  }

  //configure to allow sticky search, filter, sort option
  const petLeaderboardData = useMemo<PetLeaderboardItem[]>(() => {
    const header = {
      type: "header" as const,
      title: "Top Pets This Week",
    };

    if (error) {
      return [
        header,
        {
          type: "error" as const,
          data: [],
        },
      ];
    }

    if (!petsData?.results || petsData.results.length === 0) {
      return [
        header,
        {
          type: "empty" as const,
          data: [],
        },
      ];
    }

    return [
      header,
      ...petsData.results.map((pet) => ({
        type: "pet" as const,
        data: pet,
      })),
    ];
  }, [petsData, error]);

  const renderItem = useCallback<ListRenderItem<PetLeaderboardItem>>(
    ({ item, index }) => {
      switch (item.type) {
        case "header":
          return (
            <LeaderboardFilterHeader
              onSearch={handleSearchChange}
              timeframe={filters.timeframe ?? undefined}
              onTimeframeChange={handleTimeframeChange}
              filterTypes={filters.petType}
              onFilterTypesChange={handleFilterTypesChange}
              onClearFilters={handleClearFilters}
            />
          );

        case "empty":
          return (
            <View className="flex-1 items-center justify-start p-8 min-h-96 my-14">
              <Text className="text-2xl text-mutedForeground text-center">
                No pets found matching your criteria.
              </Text>
              <Text className="text-md text-mutedForeground mt-2 text-center">
                Try adjusting your search or filters to see more results.
              </Text>
            </View>
          );

        case "error":
          return (
            <View className="items-center justify-start p-8 min-h-96 my-14">
              <Text className="text-red-500 mb-2 text-center text-2xl">
                Failed to load pet leaderboard. Please try again.
              </Text>
              <TouchableOpacity
                className="border border-gray-400 px-4 py-1.5 rounded-md"
                onPress={() => refetch()}
              >
                <Text className="text-lg">Retry</Text>
              </TouchableOpacity>
            </View>
          );

        case "pet":
          return (
            <View className="px-2">
              <PetLeaderboardCard pet={item.data} priority={index > 0 && index < 4} />
            </View>
          );

        default:
          return null;
      }
    },
    [
      filters.timeframe,
      filters.petType,
      handleSearchChange,
      handleTimeframeChange,
      handleFilterTypesChange,
      handleClearFilters,
      refetch,
    ]
  );

  const listHeader = useMemo(
    () => (
      <View className="gap-2">
        <MatchBanner />
        <TouchableOpacity accessibilityRole="button" className="mx-4 items-center rounded-xl bg-primary py-3"
          onPress={() => rootNavigation.navigate("PetsRoom")}>
          <Text className="font-semibold text-white">Open Pets Room</Text>
        </TouchableOpacity>
        <PetLeaderboardHero isAuthenticated={isAuthenticated} />
      </View>
    ),
    [isAuthenticated, rootNavigation],
  );

  if (isLoading || petsLoading) {
    return <PetLeaderboardLoadingSkeleton />;
  }

  return (
    <ImageBackground>
      <SafeAreaView className="flex-1" edges={!isAuthenticated ? ["top", "bottom"] : []}>
        <FlatList
          ref={flatListRef}
          data={petLeaderboardData}
          keyExtractor={(item, index) => {
            if (item.type === "pet") {
              return item.data?.id?.toString() ?? `pet-${index}`;
            }
            return `${item.type}-${index}`;
          }}
          ListHeaderComponent={listHeader}
          stickyHeaderIndices={[1]}
          contentContainerStyle={{ gap: 10 }}
          renderItem={renderItem}
          // FlatList is a PureComponent; the filter header lives inside `data`.
          // During a filter refetch `data` may keep the same reference, so pass
          // `extraData` to guarantee the sticky filter header re-renders with
          // fresh filter state (otherwise toggles can appear to do nothing).
          extraData={filters}
          initialNumToRender={4}
          windowSize={5}
          maxToRenderPerBatch={4}
          // Keep false: clipping mis-measures the large gradient/carousel
          // ListHeaderComponent, rendering it cut off after it scrolls out of
          // view or the screen remounts on navigation.
          removeClippedSubviews={false}
          ListFooterComponent={
            <PetLeaderboardPagination
              totalCount={petsData?.count || 0}
              page={currentPage}
              limit={limit}
              resultsCount={petsData?.results.length || 0}
              onPageChange={handlePageChange}
            />
          }
        />

      </SafeAreaView>

      { (showTerms && !isAuthenticated)  && (
        <TermsModal
          visible={showTerms}
          onAccept={onAccept}
          setVisible={setShowTerms}
          onDecline={() => {
            setShowTerms(false)
            navigation.navigate('SignIn')
          }}
        />
      )}
      <DonationInfoModal />
    </ImageBackground>
  );
}
