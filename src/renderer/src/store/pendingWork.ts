// Work beside the document that waits to be saved, such as edits of files that the document links to. A module that
// holds such work registers it here, so that the window neither closes nor shows another document before it is saved.

export interface PendingWork {
    /** Whether there is work that is not saved yet. */
    isPending(): boolean;
    /** Saves or gives up the work. Resolves to whether to go on. */
    settle(): Promise<boolean>;
    /** Calls the listener when the work changes. Returns a function that stops it. */
    subscribe(listener: () => void): () => void;
}

const works = new Set<PendingWork>();

/** Returns a function that takes the work out again. */
export function registerPendingWork(work: PendingWork): () => void {
    works.add(work);
    return () => works.delete(work);
}

export function hasPendingWork(): boolean {
    return [...works].some((work) => work.isPending());
}

export async function settlePendingWork(): Promise<boolean> {
    for (const work of works) {
        if (!(await work.settle()))
            return false;
    }

    return true;
}

/** Calls the listener when any work changes. It covers the work registered so far. */
export function subscribePendingWork(listener: () => void): () => void {
    const stops = [...works].map((work) => work.subscribe(listener));
    return () => stops.forEach((stop) => stop());
}
