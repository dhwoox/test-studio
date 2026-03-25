const SESSION_TITLE_PREFIX = 'test-stduio:'
const LEGACY_SESSION_TITLE_PREFIX = 'DOT Studio:'
const SESSION_METADATA_PATTERN = /^(?:test-stduio|DOT Studio):\s*(.*?)\s*\[studio:([^:\]]+):([^\]]+)\]\s*$/

export function buildStudioSessionTitle(performerId: string, performerName: string, configHash: string): string {
    return `${SESSION_TITLE_PREFIX} ${performerName} [studio:${performerId}:${configHash}]`
}

export function parseStudioSessionTitle(title: string | undefined | null): {
    label: string
    performerId: string
    configHash: string
    legacy: boolean
} | null {
    if (!title || (!title.startsWith(SESSION_TITLE_PREFIX) && !title.startsWith(LEGACY_SESSION_TITLE_PREFIX))) {
        return null
    }

    const match = title.match(SESSION_METADATA_PATTERN)
    if (!match) {
        return null
    }

    return {
        label: match[1].trim(),
        performerId: match[2],
        configHash: match[3],
        legacy: title.startsWith(LEGACY_SESSION_TITLE_PREFIX),
    }
}

export function renameStudioSessionTitle(
    title: string | undefined | null,
    nextLabel: string,
): string | null {
    const parsed = parseStudioSessionTitle(title)
    if (!parsed) {
        return null
    }
    return buildStudioSessionTitle(parsed.performerId, nextLabel.trim(), parsed.configHash)
}
