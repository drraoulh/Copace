import { randomUUID } from 'expo-crypto';
import { createStore } from './createStore';
import { Repo } from './repo';

export const store = createStore();
export const repo = new Repo(store, randomUUID);
