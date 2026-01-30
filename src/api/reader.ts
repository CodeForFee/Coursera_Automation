// Reader - Marks reading materials as completed

import { BASE_URL } from './config';

export class Reader {
  private courseId: string;
  private itemId: string;
  private userId: string;
  private csrfToken: string;
  private cookies: string;

  constructor(
    courseId: string,
    itemId: string,
    userId: string,
    csrfToken: string,
    cookies: string
  ) {
    this.courseId = courseId;
    this.itemId = itemId;
    this.userId = userId;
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

  async readItem(): Promise<boolean> {
    const url = `${BASE_URL}onDemandSupplementCompletions.v1`;
    
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          courseId: this.courseId,
          itemId: this.itemId,
          userId: parseInt(this.userId, 10),
        }),
        credentials: 'include',
      });

      const text = await response.text();
      
      if (!text.includes('Completed') && response.status !== 200) {
        console.error(`[Skipera] Couldn't read item ${this.itemId}!`);
        return false;
      }
      
      console.log(`[Skipera] Completed reading: ${this.itemId}`);
      return true;
    } catch (error) {
      console.error(`[Skipera] Error reading item:`, error);
      return false;
    }
  }
}
