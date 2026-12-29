// The worker receives notation directly and only reuses the previous generation.
// Full keys avoid hashing, and every new worker starts with an empty session.
export const read = (text) => ({ text })
export const digest = (key) => key
export const version = () => 'local'
export const store = () => ({ get() {}, set() {} })
