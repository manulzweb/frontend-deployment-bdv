import { configureStore } from "@reduxjs/toolkit";
import { institutionsReducer } from "~/modules/institutions/store/institutionsSlice";

export const store = configureStore({
  reducer: {
    institutions: institutionsReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
