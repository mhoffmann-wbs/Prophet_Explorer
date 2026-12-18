import { createContext, useContext } from 'react'

/** Presenter mode (📽 Present in the top bar): larger type, and a Step-by-Step bar on every main view. */
export const PresenterContext = createContext(false)

export const usePresenting = () => useContext(PresenterContext)
