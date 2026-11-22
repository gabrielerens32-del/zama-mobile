import {
    createContext,
    ReactNode,
    useContext,
    useState,
} from 'react';

type FavoriteFoodContextType = {
  favorites: string[];

  toggleFavorite: (
    foodId: string
  ) => void;

  isFavorite: (
    foodId: string
  ) => boolean;
};

const FavoriteFoodContext =
  createContext<
    FavoriteFoodContextType | undefined
  >(undefined);

export function FavoriteFoodProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [favorites, setFavorites] =
    useState<string[]>([]);

  const toggleFavorite = (
    foodId: string
  ) => {
    setFavorites((prev) => {
      if (prev.includes(foodId)) {
        return prev.filter(
          (id) => id !== foodId
        );
      }

      return [...prev, foodId];
    });
  };

  const isFavorite = (
    foodId: string
  ) => {
    return favorites.includes(
      foodId
    );
  };

  return (
    <FavoriteFoodContext.Provider
      value={{
        favorites,
        toggleFavorite,
        isFavorite,
      }}
    >
      {children}
    </FavoriteFoodContext.Provider>
  );
}

export function useFavoriteFood() {
  const context = useContext(
    FavoriteFoodContext
  );

  if (!context) {
    throw new Error(
      'useFavoriteFood must be used inside FavoriteFoodProvider'
    );
  }

  return context;
}