import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Utils.ts pulls runtime values from 'obsidian' (types-only package, no runtime
// entry) and VaultChangeModal from 'modals' (heavy graph) — stub both so the
// module loads under node. The debounce tests only exercise `Util.debounce`.
vi.mock('obsidian', () => ({
    TFile: class TFile {},
    TFolder: class TFolder {},
    Keymap: { isModifier: () => false },
    Platform: { isMobile: false },
    normalizePath: (p: string) => p,
}));
vi.mock('modals', () => ({ VaultChangeModal: class {} }));

import * as Util from '../src/utils/Utils';

describe('debounce', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('coalesces rapid calls into one trailing invocation', () => {
        const fn = vi.fn();
        const debounced = Util.debounce(fn, 100);

        debounced('a');
        debounced('b');
        debounced('c');
        expect(fn).not.toHaveBeenCalled();

        vi.advanceTimersByTime(99);
        expect(fn).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);
        expect(fn).toHaveBeenCalledTimes(1);
        expect(fn).toHaveBeenCalledWith('c');
    });

    it('cancel() drops the pending call', () => {
        const fn = vi.fn();
        const debounced = Util.debounce(fn, 100);

        debounced('a');
        debounced.cancel();
        vi.runAllTimers();
        expect(fn).not.toHaveBeenCalled();

        // A call after cancel schedules a fresh timer that still fires.
        debounced('b');
        vi.runAllTimers();
        expect(fn).toHaveBeenCalledTimes(1);
        expect(fn).toHaveBeenCalledWith('b');
    });
});
