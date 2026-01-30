// Main Skipera Class - Core functionality for auto-completing Coursera content

import { BASE_URL, COURSE_MATERIALS_PARAMS, VIDEO_METADATA_PARAMS } from './config';
import { Watcher } from './watcher';
import { Reader } from './reader';
import type {
  CourseItem,
  CourseMaterialsResponse,
  VideoMetadata,
  VideoMetadataResponse,
  UserPermissionsResponse,
  ProcessingProgress,
  ProcessingItem,
  CookieData,
} from './types';

export type ProgressCallback = (progress: ProcessingProgress) => void;

export class Skipera {
  private userId: string | null = null;
  private courseId: string | null = null;
  private slug: string;
  private cookies: CookieData;
  private cookieString: string;
  private csrfToken: string;
  private isProcessing = false;
  private shouldStop = false;
  private onProgress?: ProgressCallback;

  constructor(slug: string, cookies: CookieData) {
    this.slug = slug;
    this.cookies = cookies;
    this.cookieString = this.buildCookieString(this.cookies);
    this.csrfToken = cookies['CSRF3-Token'] || '';
  }

  private buildCookieString(cookies: CookieData): string {
    return Object.entries(cookies)
      .filter(([_, value]) => value !== undefined)
      .map(([key, value]) => `${key}=${value}`)
      .join('; ');
  }

  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'x-csrf3-token': this.csrfToken,
    };
  }

  setProgressCallback(callback: ProgressCallback): void {
    this.onProgress = callback;
  }

  stop(): void {
    this.shouldStop = true;
  }

  isRunning(): boolean {
    return this.isProcessing;
  }

  async getUserId(): Promise<boolean> {
    try {
      const response = await fetch(`${BASE_URL}adminUserPermissions.v1?q=my`, {
        method: 'GET',
        headers: this.getHeaders(),
        credentials: 'include',
      });

      const data: UserPermissionsResponse = await response.json();

      if (data.elements && data.elements.length > 0) {
        this.userId = data.elements[0].id;
        console.log(`[Skipera] User ID: ${this.userId}`);
        return true;
      }

      if (data.errorCode) {
        console.error(`[Skipera] Error: ${data.errorCode}`);
      }
      return false;
    } catch (error) {
      console.error('[Skipera] Error getting user ID:', error);
      return false;
    }
  }

  async getCourseInfo(): Promise<{ courseId: string; items: CourseItem[] } | null> {
    try {
      const params = new URLSearchParams({
        ...COURSE_MATERIALS_PARAMS,
        slug: this.slug,
      });

      const response = await fetch(
        `${BASE_URL}onDemandCourseMaterials.v2/?${params.toString()}`,
        {
          method: 'GET',
          headers: this.getHeaders(),
          credentials: 'include',
        }
      );

      const data: CourseMaterialsResponse = await response.json();

      if (!data.elements || data.elements.length === 0) {
        console.error('[Skipera] Course not found');
        return null;
      }

      this.courseId = data.elements[0].id;
      const items = data.linked['onDemandCourseMaterialItems.v2'] || [];
      const modules = data.linked['onDemandCourseMaterialModules.v1'] || [];

      console.log(`[Skipera] Course ID: ${this.courseId}`);
      console.log(`[Skipera] Number of Modules: ${modules.length}`);
      console.log(`[Skipera] Number of Items: ${items.length}`);

      return { courseId: this.courseId, items };
    } catch (error) {
      console.error('[Skipera] Error getting course info:', error);
      return null;
    }
  }

  async getVideoMetadata(itemId: string): Promise<VideoMetadata | null> {
    if (!this.courseId) return null;

    try {
      const params = new URLSearchParams(VIDEO_METADATA_PARAMS);
      const response = await fetch(
        `${BASE_URL}onDemandLectureVideos.v1/${this.courseId}~${itemId}?${params.toString()}`,
        {
          method: 'GET',
          headers: this.getHeaders(),
          credentials: 'include',
        }
      );

      const data: VideoMetadataResponse = await response.json();

      if (!data.elements || data.elements.length === 0) {
        return null;
      }

      return {
        canSkip: !data.elements[0].disableSkippingForward,
        trackingId: data.linked['onDemandVideos.v1'][0].id,
        startMs: data.elements[0].startMs,
        endMs: data.elements[0].endMs,
      };
    } catch (error) {
      console.error('[Skipera] Error getting video metadata:', error);
      return null;
    }
  }

  async watchItem(item: CourseItem, metadata: VideoMetadata): Promise<boolean> {
    if (!this.userId || !this.courseId) return false;

    const watcher = new Watcher(
      item,
      metadata,
      this.userId,
      this.slug,
      this.courseId,
      this.csrfToken,
      this.cookieString
    );

    return await watcher.watchItem();
  }

  async readItem(itemId: string): Promise<boolean> {
    if (!this.userId || !this.courseId) return false;

    const reader = new Reader(
      this.courseId,
      itemId,
      this.userId,
      this.csrfToken,
      this.cookieString
    );

    return await reader.readItem();
  }

  async processCourse(): Promise<ProcessingProgress> {
    if (this.isProcessing) {
      throw new Error('Already processing');
    }

    this.isProcessing = true;
    this.shouldStop = false;

    const progress: ProcessingProgress = {
      total: 0,
      completed: 0,
      failed: 0,
      items: [],
    };

    try {
      // Get user ID
      if (!await this.getUserId()) {
        throw new Error('Could not get user ID. Please make sure you are logged in.');
      }

      // Get course info
      const courseInfo = await this.getCourseInfo();
      if (!courseInfo) {
        throw new Error('Could not get course info. Please check the course slug.');
      }

      // Filter items to process (videos and reading materials only)
      const itemsToProcess = courseInfo.items.filter(
        item => item.contentSummary.typeName === 'lecture' || 
                item.contentSummary.typeName === 'supplement'
      );

      progress.total = itemsToProcess.length;
      progress.items = itemsToProcess.map(item => ({
        ...item,
        status: 'pending' as const,
      }));

      this.onProgress?.(progress);

      // Process each item
      for (let i = 0; i < itemsToProcess.length; i++) {
        if (this.shouldStop) {
          console.log('[Skipera] Processing stopped by user');
          break;
        }

        const item = itemsToProcess[i];
        const processingItem = progress.items[i] as ProcessingItem;
        processingItem.status = 'processing';
        progress.current = item.name;
        this.onProgress?.(progress);

        try {
          let success = false;

          if (item.contentSummary.typeName === 'lecture') {
            // Process video
            console.log(`[Skipera] Processing video: ${item.name}`);
            const metadata = await this.getVideoMetadata(item.id);
            
            if (metadata) {
              success = await this.watchItem(item, metadata);
            } else {
              console.error(`[Skipera] Could not get metadata for ${item.name}`);
            }
          } else if (item.contentSummary.typeName === 'supplement') {
            // Process reading material
            console.log(`[Skipera] Processing reading: ${item.name}`);
            success = await this.readItem(item.id);
          }

          if (success) {
            processingItem.status = 'completed';
            progress.completed++;
          } else {
            processingItem.status = 'failed';
            processingItem.error = 'Failed to complete item';
            progress.failed++;
          }
        } catch (error) {
          processingItem.status = 'failed';
          processingItem.error = error instanceof Error ? error.message : 'Unknown error';
          progress.failed++;
        }

        this.onProgress?.(progress);

        // Small delay between items to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    } catch (error) {
      console.error('[Skipera] Error processing course:', error);
      throw error;
    } finally {
      this.isProcessing = false;
      progress.current = undefined;
    }

    return progress;
  }
}

// Utility to get cookies from Chrome extension API
export async function getCourseraCookies(): Promise<CookieData> {
  return new Promise((resolve) => {
    chrome.cookies.getAll({ domain: '.coursera.org' }, (cookies) => {
      const cookieData: CookieData = {};
      for (const cookie of cookies) {
        cookieData[cookie.name] = cookie.value;
      }
      resolve(cookieData);
    });
  });
}

// Extract course slug from URL
export function extractSlugFromUrl(url: string): string | null {
  const match = url.match(/coursera\.org\/learn\/([^\/\?]+)/);
  return match ? match[1] : null;
}
