// The active presentation contract for the learner shell, or null when EXPERIENCE_BANDS is off.
import {createContext, useContext} from 'react';

export const PresentationContext = createContext(null);
export const usePresentationContext = () => useContext(PresentationContext);
