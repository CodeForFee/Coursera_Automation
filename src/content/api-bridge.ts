// API Bridge - Executes API calls in page context where cookies are available

import { BASE_URL, COURSE_MATERIALS_PARAMS, VIDEO_METADATA_PARAMS } from '../api/config';
import type {
  CourseItem,
  CourseMaterialsResponse,
  VideoMetadata,
  VideoMetadataResponse,
  UserPermissionsResponse,
} from '../api/types';

// Get CSRF token from cookies
function getCSRFToken(): string {
  const match = document.cookie.match(/CSRF3-Token=([^;]+)/);
  return match ? match[1] : '';
}

function getHeaders(includeContentType = false): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'x-csrf3-token': getCSRFToken(),
  };
  
  if (includeContentType) {
    headers['Content-Type'] = 'application/json';
  }
  
  return headers;
}

// API Functions that run in page context
export async function getUserId(): Promise<string | null> {
  try {
    const response = await fetch(`${BASE_URL}adminUserPermissions.v1?q=my`, {
      method: 'GET',
      headers: getHeaders(),
      credentials: 'include',
    });

    const data: UserPermissionsResponse = await response.json();
    console.log('[Skipera] getUserId response:', data);

    if (data.elements && data.elements.length > 0) {
      return data.elements[0].id;
    }

    if (data.errorCode) {
      console.error(`[Skipera] Error: ${data.errorCode}`);
    }
    return null;
  } catch (error) {
    console.error('[Skipera] Error getting user ID:', error);
    return null;
  }
}

export async function getCourseInfo(slug: string): Promise<{ courseId: string; items: CourseItem[] } | null> {
  try {
    const params = new URLSearchParams({
      ...COURSE_MATERIALS_PARAMS,
      slug: slug,
    });

    console.log('[Skipera] Fetching course info for slug:', slug);
    console.log('[Skipera] API URL:', `${BASE_URL}onDemandCourseMaterials.v2/?${params.toString()}`);

    const response = await fetch(
      `${BASE_URL}onDemandCourseMaterials.v2/?${params.toString()}`,
      {
        method: 'GET',
        headers: getHeaders(),
        credentials: 'include',
      }
    );

    console.log('[Skipera] Response status:', response.status);

    if (!response.ok) {
      console.error('[Skipera] API request failed with status:', response.status);
      const text = await response.text();
      console.error('[Skipera] Response text:', text);
      return null;
    }

    const data: CourseMaterialsResponse = await response.json();
    console.log('[Skipera] getCourseInfo response:', data);

    // Check for error in response
    if ((data as any).errorCode) {
      console.error('[Skipera] API returned error:', (data as any).errorCode, (data as any).message);
      return null;
    }

    if (!data.elements || data.elements.length === 0) {
      console.error('[Skipera] Course not found - no elements in response');
      console.error('[Skipera] Full response:', JSON.stringify(data, null, 2));
      return null;
    }

    const courseId = data.elements[0].id;
    const items = data.linked?.['onDemandCourseMaterialItems.v2'] || [];

    console.log('[Skipera] Course ID:', courseId);
    console.log('[Skipera] Total items:', items.length);

    return { courseId, items };
  } catch (error) {
    console.error('[Skipera] Error getting course info:', error);
    return null;
  }
}

export async function getVideoMetadata(courseId: string, itemId: string): Promise<VideoMetadata | null> {
  try {
    const params = new URLSearchParams(VIDEO_METADATA_PARAMS);
    const response = await fetch(
      `${BASE_URL}onDemandLectureVideos.v1/${courseId}~${itemId}?${params.toString()}`,
      {
        method: 'GET',
        headers: getHeaders(),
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

export async function watchVideoStart(userId: string, slug: string, itemId: string): Promise<boolean> {
  try {
    const response = await fetch(
      `${BASE_URL}opencourse.v1/user/${userId}/course/${slug}/item/${itemId}/lecture/videoEvents/play?autoEnroll=false`,
      {
        method: 'POST',
        headers: getHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ contentRequestBody: {} }),
      }
    );
    return response.status === 200;
  } catch (error) {
    console.error('[Skipera] Error starting video:', error);
    return false;
  }
}

export async function watchVideoEnd(userId: string, slug: string, itemId: string): Promise<boolean> {
  try {
    const response = await fetch(
      `${BASE_URL}opencourse.v1/user/${userId}/course/${slug}/item/${itemId}/lecture/videoEvents/ended?autoEnroll=false`,
      {
        method: 'POST',
        headers: getHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ contentRequestBody: {} }),
      }
    );
    return response.status === 200;
  } catch (error) {
    console.error('[Skipera] Error ending video:', error);
    return false;
  }
}

export async function updateVideoProgress(
  userId: string,
  courseId: string,
  trackingId: string,
  timeCommitment: number
): Promise<boolean> {
  try {
    const response = await fetch(
      `${BASE_URL}onDemandVideoProgresses.v1/${userId}~${courseId}~${trackingId}`,
      {
        method: 'PUT',
        headers: getHeaders(true),
        credentials: 'include',
        body: JSON.stringify({
          videoProgressId: `${userId}~${courseId}~${trackingId}`,
          viewedUpTo: timeCommitment + 2000,
        }),
      }
    );
    return response.status === 204 || response.status === 200;
  } catch (error) {
    console.error('[Skipera] Error updating progress:', error);
    return false;
  }
}

export async function completeReading(courseId: string, itemId: string, userId: string): Promise<boolean> {
  try {
    const response = await fetch(`${BASE_URL}onDemandSupplementCompletions.v1`, {
      method: 'POST',
      headers: getHeaders(true),
      credentials: 'include',
      body: JSON.stringify({
        courseId: courseId,
        itemId: itemId,
        userId: parseInt(userId, 10),
      }),
    });

    const text = await response.text();
    return text.includes('Completed') || response.status === 200 || response.status === 201;
  } catch (error) {
    console.error('[Skipera] Error completing reading:', error);
    return false;
  }
}
