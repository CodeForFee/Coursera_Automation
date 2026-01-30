// Video Watcher - Marks videos as watched

import { BASE_URL } from './config';
import type { CourseItem, VideoMetadata } from './types';

export class Watcher {
  private item: CourseItem;
  private metadata: VideoMetadata;
  private userId: string;
  private slug: string;
  private courseId: string;
  private csrfToken: string;
  private cookies: string;

  constructor(
    item: CourseItem,
    metadata: VideoMetadata,
    userId: string,
    slug: string,
    courseId: string,
    csrfToken: string,
    cookies: string
  ) {
    this.item = item;
    this.metadata = metadata;
    this.userId = userId;
    this.slug = slug;
    this.courseId = courseId;
    this.csrfToken = csrfToken;
    this.cookies = cookies;
  }

  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'x-csrf3-token': this.csrfToken,
      'Cookie': this.cookies,
    };
  }

  async watchItem(): Promise<boolean> {
    try {
      if (this.metadata.canSkip) {
        console.log(`[Skipera] Skippable video: ${this.item.name}`);
        return await this.endItem();
      } else {
        console.log(`[Skipera] Non-skippable video: ${this.item.name}`);
        const started = await this.startItem();
        if (!started) return false;
        
        await this.updateProgress();
        return await this.endItem();
      }
    } catch (error) {
      console.error(`[Skipera] Error watching item ${this.item.name}:`, error);
      return false;
    }
  }

  private async startItem(): Promise<boolean> {
    const url = `${BASE_URL}opencourse.v1/user/${this.userId}/course/${this.slug}/item/${this.item.id}/lecture/videoEvents/play?autoEnroll=false`;
    
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ contentRequestBody: {} }),
        credentials: 'include',
      });

      if (response.status !== 200) {
        console.error(`[Skipera] Couldn't start video ${this.item.name}!`);
        return false;
      }
      
      console.log(`[Skipera] Started video: ${this.item.name}`);
      return true;
    } catch (error) {
      console.error(`[Skipera] Error starting video:`, error);
      return false;
    }
  }

  private async endItem(): Promise<boolean> {
    const url = `${BASE_URL}opencourse.v1/user/${this.userId}/course/${this.slug}/item/${this.item.id}/lecture/videoEvents/ended?autoEnroll=false`;
    
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ contentRequestBody: {} }),
        credentials: 'include',
      });

      if (response.status !== 200) {
        console.error(`[Skipera] Couldn't end watching ${this.item.name}`);
        return false;
      }
      
      console.log(`[Skipera] Completed video: ${this.item.name}`);
      return true;
    } catch (error) {
      console.error(`[Skipera] Error ending video:`, error);
      return false;
    }
  }

  private async updateProgress(): Promise<boolean> {
    const url = `${BASE_URL}onDemandVideoProgresses.v1/${this.userId}~${this.courseId}~${this.metadata.trackingId}`;
    
    try {
      const response = await fetch(url, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify({
          videoProgressId: `${this.userId}~${this.courseId}~${this.metadata.trackingId}`,
          viewedUpTo: this.item.timeCommitment + 2000,
        }),
        credentials: 'include',
      });

      if (response.status !== 204 && response.status !== 200) {
        console.error(`[Skipera] Couldn't update progress for ${this.item.name}`);
        return false;
      }
      
      // Small delay for processing
      await new Promise(resolve => setTimeout(resolve, 500));
      console.log(`[Skipera] Updated progress: ${this.item.name}`);
      return true;
    } catch (error) {
      console.error(`[Skipera] Error updating progress:`, error);
      return false;
    }
  }
}
