"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useCallback, Suspense } from "react";
import {
  parseAsArrayOf,
  parseAsString,
  useQueryState,
  useQueryStates,
} from "nuqs";
import { useAuth } from "@/components/auth-provider";
import { SearchInput } from "@/components/shared/search-input";
import { PetLeaderboardGrid } from "@/components/modules/pet-leaderboard/pet-leaderboard-grid";
import { PetLeaderboardHero } from "@/components/modules/pet-leaderboard/pet-leaderboard-hero";
import { SortFilterControls } from "@/components/modules/pet-leaderboard/sort-filter-controls";
import { PetLeaderboardSidebar } from "@/components/modules/pet-leaderboard/pet-leaderboard-sidebar";
import { PetLeaderboardMobileFilter } from "@/components/modules/pet-leaderboard/pet-leaderboard-mobile-filter";
import { CutieCard } from "@/components/modules/christmas-cutie";
import { DonationInfoModal } from "@/components/modules/pet-leaderboard/donation-info-modal";
import { PetLeaderboardLoadingSkeleton } from "@/components/modules/pet-leaderboard/pet-leaderboard-loading-skeleton";
import { useDebouncedSearchParam } from "@/hooks/use-debounced-search-param";
import type { PetLeaderboardTimeframe } from "@/types";
import { pageParam, timeframeParam } from "@/lib/search-params";

const PetLeaderboardContent = () => {
  const { isAuthenticated, isLoading } = useAuth();

  const [filters, setFilters] = useQueryStates(
    {
      timeframe: timeframeParam,
      petType: parseAsArrayOf(parseAsString).withDefault([]),
    },
    { shallow: true, clearOnDefault: true, history: "replace" },
  );

  const [page, setPage] = useQueryState(
    "page",
    pageParam.withOptions({
      shallow: true,
      clearOnDefault: true,
      history: "push",
    }),
  );

  const {
    inputValue: searchInput,
    setValue: setSearchValue,
    urlValue: searchQuery,
  } = useDebouncedSearchParam("search");

  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setSearchValue(e.target.value);
      void setPage(1);
    },
    [setSearchValue, setPage],
  );

  const handleTimeframeChange = useCallback(
    (next: PetLeaderboardTimeframe) => {
      void setFilters({
        timeframe: (next ?? null) as typeof filters.timeframe,
      });
      void setPage(1);
    },
    [setFilters, setPage],
  );

  const handleFilterTypesChange = useCallback(
    (newTypes: string[]) => {
      void setFilters({ petType: newTypes });
      void setPage(1);
    },
    [setFilters, setPage],
  );

  const handleClearFilters = useCallback(() => {
    void setFilters({ timeframe: null, petType: [] });
    setSearchValue("");
    void setPage(1);
  }, [setFilters, setPage, setSearchValue]);

  const handlePageChange = useCallback(
    (next: number) => {
      void setPage(next);
    },
    [setPage],
  );

  if (isLoading) {
    return <PetLeaderboardLoadingSkeleton />;
  }

  return (
    <>
      <main className='min-h-screen-nav w-full'>
        <PetLeaderboardHero isAuthenticated={isAuthenticated} />
        <div className="container mx-auto px-4 py-3">
          <Button asChild><Link href="/pets-room">Open Pets Room</Link></Button>
        </div>
        <div className='sticky top-16 z-40 bg-background border-b shadow-sm'>
          <div className='container mx-auto px-4 py-3 flex flex-col gap-3 lg:flex-row lg:items-center'>
            <SearchInput
              value={searchInput}
              onChange={handleSearchChange}
              placeholder='Search pets...'
              className='lg:w-64'
            />
            <SortFilterControls
              timeframe={filters.timeframe ?? undefined}
              onTimeframeChange={handleTimeframeChange}
              filterTypes={filters.petType}
              onClearFilters={handleClearFilters}
            />
          </div>
          <PetLeaderboardMobileFilter
            filterTypes={filters.petType}
            onFilterTypesChange={handleFilterTypesChange}
          />
        </div>
        <div className='container mx-auto px-4 mt-6'>
          <CutieCard className='mb-6' />
          <div className='flex gap-8'>
            <PetLeaderboardSidebar
              filterTypes={filters.petType}
              onFilterTypesChange={handleFilterTypesChange}
            />
            <div className='flex-1 min-w-0'>
              <PetLeaderboardGrid
                timeframe={filters.timeframe ?? undefined}
                filterTypes={filters.petType}
                search={searchQuery}
                page={page}
                onPageChange={handlePageChange}
              />
            </div>
          </div>
        </div>
      </main>
      <DonationInfoModal />
    </>
  );
};

const PetLeaderboardPage = () => (
  <Suspense fallback={<PetLeaderboardLoadingSkeleton />}>
    <PetLeaderboardContent />
  </Suspense>
);

export default PetLeaderboardPage;
