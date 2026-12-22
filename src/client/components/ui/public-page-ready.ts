import { createContext } from 'react';

// Decorative entrances may wait until the route cover has fully left.
// They never register pending work or delay navigation/data readiness.
export const PublicPageReadyContext = createContext(true);
