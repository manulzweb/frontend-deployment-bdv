import {
  combineReducers,
  configureStore,
  createAction,
  type UnknownAction,
} from "@reduxjs/toolkit";
import { institutionsReducer } from "~/modules/institutions/store/institutionsSlice";

const appReducer = combineReducers({
  institutions: institutionsReducer,
});

export type RootState = ReturnType<typeof appReducer>;

/** Dispatched when the session ends, so the next user never sees the previous user's data. */
export const sessionEnded = createAction("session/ended");

function rootReducer(state: RootState | undefined, action: UnknownAction): RootState {
  return appReducer(sessionEnded.match(action) ? undefined : state, action);
}

/** Creates a store per request on the server and per app mount in the browser, so no state is shared between users. */
export function makeStore() {
  return configureStore({ reducer: rootReducer });
}

export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore["dispatch"];
