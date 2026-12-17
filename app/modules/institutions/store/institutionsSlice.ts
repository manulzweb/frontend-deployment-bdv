import { invalidateInstitutions } from "../hooks/useInstitutions";
import {
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";
import { ApiError } from "~/shared/api/httpClient";
import { institutionService } from "../services/institutionService";
import type {
  Institution,
  InstitutionFilters,
  InstitutionPayload,
  InstitutionUpdatePayload,
} from "../types/institution.types";

export interface SerializedApiError {
  status: number;
  message: string;
}

export interface InstitutionsState {
  items: Institution[];
  loadRequestId: string | null;
  selectedInstitution: Institution | null;
  loading: boolean;
  submitting: boolean;
  error: string | null;
}

const initialState: InstitutionsState = {
  items: [],
  loadRequestId: null,
  selectedInstitution: null,
  // Starts loading so views don't announce "no institutions" before the first fetch.
  loading: true,
  submitting: false,
  error: null,
};

function toSerializedError(
  error: unknown,
  fallbackMessage: string,
): SerializedApiError {
  if (error instanceof ApiError) {
    return { status: error.status, message: error.message };
  }
  if (error instanceof Error) {
    return { status: 0, message: error.message };
  }
  return { status: 0, message: fallbackMessage };
}

export const fetchInstitutions = createAsyncThunk<
  Institution[],
  InstitutionFilters | undefined,
  { rejectValue: SerializedApiError }
>("institutions/fetchAll", async (filters, { rejectWithValue }) => {
  try {
    return await institutionService.getAll(filters);
  } catch (error) {
    return rejectWithValue(
      toSerializedError(error, "No se pudieron cargar las instituciones."),
    );
  }
});

export const fetchInstitutionById = createAsyncThunk<
  Institution,
  string,
  { rejectValue: SerializedApiError }
>("institutions/fetchById", async (id, { rejectWithValue }) => {
  try {
    return await institutionService.getById(id);
  } catch (error) {
    return rejectWithValue(
      toSerializedError(error, "No se pudo cargar la información de tu institución."),
    );
  }
});

export const createInstitution = createAsyncThunk<
  Institution,
  InstitutionPayload,
  { rejectValue: SerializedApiError }
>("institutions/create", async (payload, { rejectWithValue }) => {
  try {
    const created = await institutionService.create(payload);
    invalidateInstitutions();
    return created;
  } catch (error) {
    return rejectWithValue(
      toSerializedError(error, "No se pudo crear la institución. Intenta nuevamente."),
    );
  }
});

export const updateInstitution = createAsyncThunk<
  Institution,
  { id: string; data: InstitutionUpdatePayload },
  { rejectValue: SerializedApiError }
>("institutions/update", async ({ id, data }, { rejectWithValue }) => {
  try {
    const updated = await institutionService.update(id, data);
    invalidateInstitutions();
    return updated;
  } catch (error) {
    return rejectWithValue(
      toSerializedError(error, "No se pudo actualizar la institución. Intenta nuevamente."),
    );
  }
});

const institutionsSlice = createSlice({
  name: "institutions",
  initialState,
  reducers: {
    setSelectedInstitution(state, action: PayloadAction<Institution | null>) {
      state.selectedInstitution = action.payload;
    },
    clearInstitutionsError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchInstitutions.pending, (state, action) => {
        state.loadRequestId = action.meta.requestId;
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchInstitutions.fulfilled, (state, action) => {
        if (state.loadRequestId !== action.meta.requestId) return;
        state.loadRequestId = null;
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchInstitutions.rejected, (state, action) => {
        if (state.loadRequestId !== action.meta.requestId) return;
        state.loadRequestId = null;
        state.loading = false;
        state.error =
          action.payload?.message ??
          action.error.message ??
          "No se pudieron cargar las instituciones.";
      })
      .addCase(fetchInstitutionById.pending, (state, action) => {
        state.loadRequestId = action.meta.requestId;
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchInstitutionById.fulfilled, (state, action) => {
        if (state.loadRequestId !== action.meta.requestId) return;
        state.loadRequestId = null;
        state.loading = false;
        state.items = [action.payload];
      })
      .addCase(fetchInstitutionById.rejected, (state, action) => {
        if (state.loadRequestId !== action.meta.requestId) return;
        state.loadRequestId = null;
        state.loading = false;
        state.error =
          action.payload?.message ??
          action.error.message ??
          "No se pudo cargar la información de tu institución.";
      })
      .addCase(createInstitution.pending, (state) => {
        state.submitting = true;
      })
      .addCase(createInstitution.fulfilled, (state, action) => {
        state.submitting = false;
        state.items = [...state.items, action.payload].sort((a, b) =>
          a.name.localeCompare(b.name, "es"),
        );
      })
      .addCase(createInstitution.rejected, (state) => {
        state.submitting = false;
      })
      .addCase(updateInstitution.pending, (state) => {
        state.submitting = true;
      })
      .addCase(updateInstitution.fulfilled, (state, action) => {
        state.submitting = false;
        const index = state.items.findIndex(
          (item) => item.id === action.payload.id,
        );
        if (index !== -1) {
          state.items[index] = action.payload;
        }
        if (state.selectedInstitution?.id === action.payload.id) {
          state.selectedInstitution = action.payload;
        }
      })
      .addCase(updateInstitution.rejected, (state) => {
        state.submitting = false;
      });
  },
});

export const { setSelectedInstitution, clearInstitutionsError } =
  institutionsSlice.actions;
export const institutionsReducer = institutionsSlice.reducer;
