import {
  configureStore,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit"
import { useSelector } from "react-redux"
const session = createSlice({
  name: "session",
  initialState: { token: sessionStorage.getItem("docly.token") },
  reducers: {
    setToken(state, action: PayloadAction<string | null>) {
      state.token = action.payload
    },
  },
})
export const store = configureStore({
  reducer: session.reducer,
  devTools: false,
})
export const useToken = () =>
  useSelector((state: ReturnType<typeof store.getState>) => state.token)
export function setSession(token: string | null) {
  if (token) sessionStorage.setItem("docly.token", token)
  else sessionStorage.removeItem("docly.token")
  store.dispatch(session.actions.setToken(token))
}
