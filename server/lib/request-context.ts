import type { Context } from 'hono'
import path from 'path'
import fs from 'fs'
import { getActiveProjectDir, STUDIO_DIR } from './config.js'

const WORKING_DIR_HEADER = 'x-dot-working-dir'

// Allowed project root directories (env override or defaults)
function getAllowedRoots(): string[] {
    const roots: string[] = []

    // Environment variable override
    if (process.env.ALLOWED_PROJECT_ROOTS) {
        roots.push(...process.env.ALLOWED_PROJECT_ROOTS.split(':').map((r) => path.resolve(r)))
    }

    // Always allow active project dir and studio dir
    roots.push(resolveRealPath(getActiveProjectDir()))
    roots.push(resolveRealPath(STUDIO_DIR))

    return roots
}

function resolveRealPath(p: string): string {
    try {
        return fs.realpathSync(p)
    } catch {
        return path.resolve(p)
    }
}

function isAuthorizedPath(candidate: string): boolean {
    const real = resolveRealPath(candidate)
    return getAllowedRoots().some((root) => real === root || real.startsWith(root + path.sep))
}

function normalizeWorkingDir(input: string): string | null {
    const trimmed = input.trim().replace(/\/+$/, '')
    if (!trimmed) {
        return null
    }

    return path.resolve(trimmed)
}

export function extractRequestWorkingDir(c: Context): string | null {
    const headerValue = c.req.header(WORKING_DIR_HEADER)
    if (headerValue) {
        return normalizeWorkingDir(headerValue)
    }

    const queryValue = c.req.query('workingDir')
    if (queryValue) {
        return normalizeWorkingDir(queryValue)
    }

    return null
}

/**
 * Resolve working directory from request context with authorization check.
 * Falls back to activeProjectDir if no explicit dir is provided.
 * Throws if the resolved path is outside allowed roots.
 */
export function resolveRequestWorkingDir(c: Context): string {
    const candidate = extractRequestWorkingDir(c) || getActiveProjectDir()
    if (!isAuthorizedPath(candidate)) {
        throw new Error(`Unauthorized working directory: ${candidate}`)
    }
    return candidate
}

/**
 * Resolve working directory from body.workingDir with authorization check.
 * Use this for routes that accept workingDir in the request body.
 */
export function resolveAuthorizedWorkingDir(bodyWorkingDir: string | undefined, c: Context): string {
    const candidate = (bodyWorkingDir ? normalizeWorkingDir(bodyWorkingDir) : null)
        || extractRequestWorkingDir(c)
        || getActiveProjectDir()
    if (!isAuthorizedPath(candidate)) {
        throw new Error(`Unauthorized working directory: ${candidate}`)
    }
    return candidate
}

export function requestDirectoryQuery(c: Context): { directory: string } {
    return { directory: resolveRequestWorkingDir(c) }
}
