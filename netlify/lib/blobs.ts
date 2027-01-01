import { getStore } from '@netlify/blobs'

export const LISTINGS_STORE_NAME = 'exchange-listings'
export const IMAGES_STORE_NAME = 'exchange-images'

export function getListingsStore() {
  return getStore({ name: LISTINGS_STORE_NAME, consistency: 'strong' })
}

export function getImagesStore() {
  return getStore({ name: IMAGES_STORE_NAME, consistency: 'strong' })
}
