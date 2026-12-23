import {
  setActiveIdentity,
  setIdentityReady,
  getActiveIdentity,
  clearActiveIdentity,
  isIdentityReady,
} from './identityStore';

describe('identityStore', () => {
  beforeEach(() => {
    clearActiveIdentity();
  });

  describe('setActiveIdentity', () => {
    it('should set uuid only and identityReady=false', () => {
      setActiveIdentity('uuid-123', null);
      const identity = getActiveIdentity();
      expect(identity.uuid).toBe('uuid-123');
      expect(identity.legacyId).toBeNull();
      expect(identity.activeUserIds).toEqual(['uuid-123']);
      expect(identity.identityReady).toBe(false);
    });

    it('should set uuid and legacyId with activeUserIds=[uuid, legacyId]', () => {
      setActiveIdentity('uuid-123', 'legacy-456');
      const identity = getActiveIdentity();
      expect(identity.uuid).toBe('uuid-123');
      expect(identity.legacyId).toBe('legacy-456');
      expect(identity.activeUserIds).toEqual(['uuid-123', 'legacy-456']);
      expect(identity.identityReady).toBe(false);
    });

    it('should set legacyId only when uuid is null', () => {
      setActiveIdentity(null, 'legacy-456');
      const identity = getActiveIdentity();
      expect(identity.uuid).toBeNull();
      expect(identity.legacyId).toBe('legacy-456');
      expect(identity.activeUserIds).toEqual(['legacy-456']);
      expect(identity.identityReady).toBe(false);
    });

    it('should set empty activeUserIds when both null', () => {
      setActiveIdentity(null, null);
      const identity = getActiveIdentity();
      expect(identity.uuid).toBeNull();
      expect(identity.legacyId).toBeNull();
      expect(identity.activeUserIds).toEqual([]);
      expect(identity.identityReady).toBe(false);
    });

    it('should always set identityReady=false after setActiveIdentity', () => {
      setActiveIdentity('uuid-123', 'legacy-456');
      expect(isIdentityReady()).toBe(false);
    });
  });

  describe('setIdentityReady', () => {
    it('should set identityReady to true', () => {
      setActiveIdentity('uuid-123', null);
      setIdentityReady(true);
      expect(isIdentityReady()).toBe(true);
    });

    it('should set identityReady to false', () => {
      setActiveIdentity('uuid-123', null);
      setIdentityReady(true);
      setIdentityReady(false);
      expect(isIdentityReady()).toBe(false);
    });
  });

  describe('getActiveIdentity', () => {
    it('should return default state before any mutation', () => {
      const identity = getActiveIdentity();
      expect(identity.uuid).toBeNull();
      expect(identity.legacyId).toBeNull();
      expect(identity.activeUserIds).toEqual([]);
      expect(identity.identityReady).toBe(false);
    });

    it('should return a copy of activeUserIds', () => {
      setActiveIdentity('uuid-123', 'legacy-456');
      const ids = getActiveIdentity().activeUserIds;
      ids.push('tampered');
      const identity = getActiveIdentity();
      expect(identity.activeUserIds).toEqual(['uuid-123', 'legacy-456']);
    });
  });

  describe('clearActiveIdentity', () => {
    it('should clear all identity fields', () => {
      setActiveIdentity('uuid-123', 'legacy-456');
      setIdentityReady(true);
      clearActiveIdentity();
      const identity = getActiveIdentity();
      expect(identity.uuid).toBeNull();
      expect(identity.legacyId).toBeNull();
      expect(identity.activeUserIds).toEqual([]);
      expect(identity.identityReady).toBe(false);
    });
  });

  describe('isIdentityReady', () => {
    it('should return false initially', () => {
      expect(isIdentityReady()).toBe(false);
    });

    it('should return true after setIdentityReady(true)', () => {
      setIdentityReady(true);
      expect(isIdentityReady()).toBe(true);
    });
  });
});
