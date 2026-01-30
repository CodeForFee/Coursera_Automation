// Types for Coursera API responses

export interface CourseraUser {
  id: string;
}

export interface CourseMaterial {
  id: string;
  name: string;
  slug: string;
}

export interface CourseModule {
  id: string;
  name: string;
  slug: string;
  description: string;
  timeCommitment: number;
  lessonIds: string[];
  optional: boolean;
}

export interface CourseLesson {
  id: string;
  name: string;
  slug: string;
  timeCommitment: number;
  elementIds: string[];
  optional: boolean;
}

export interface ContentSummary {
  typeName: 'lecture' | 'supplement' | 'ungradedAssignment' | 'staffGraded' | string;
  definition?: {
    duration?: number;
  };
}

export interface CourseItem {
  id: string;
  name: string;
  originalName: string;
  slug: string;
  timeCommitment: number;
  contentSummary: ContentSummary;
  isLocked: boolean;
}

export interface CourseMaterialsResponse {
  elements: Array<{
    id: string;
  }>;
  linked: {
    'onDemandCourseMaterialModules.v1': CourseModule[];
    'onDemandCourseMaterialLessons.v1': CourseLesson[];
    'onDemandCourseMaterialItems.v2': CourseItem[];
  };
}

export interface VideoMetadata {
  canSkip: boolean;
  trackingId: string;
  startMs?: number;
  endMs?: number;
}

export interface VideoMetadataResponse {
  elements: Array<{
    disableSkippingForward: boolean;
    startMs?: number;
    endMs?: number;
  }>;
  linked: {
    'onDemandVideos.v1': Array<{
      id: string;
    }>;
  };
}

export interface UserPermissionsResponse {
  elements: Array<{
    id: string;
  }>;
  errorCode?: string;
}

// Processing status
export type ItemStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'skipped';

export interface ProcessingItem extends CourseItem {
  status: ItemStatus;
  error?: string;
}

export interface ProcessingProgress {
  total: number;
  completed: number;
  failed: number;
  current?: string;
  items: ProcessingItem[];
}

// Message types for communication between components
export type MessageType = 
  | 'GET_COOKIES'
  | 'GET_USER_ID'
  | 'START_PROCESSING'
  | 'STOP_PROCESSING'
  | 'GET_PROGRESS'
  | 'GET_COURSE_INFO'
  | 'PROGRESS_UPDATE'
  | 'PROCESSING_COMPLETE'
  | 'PING'
  | 'ERROR';

export interface Message {
  type: MessageType;
  payload?: unknown;
}

export interface CookieData {
  CAUTH?: string;
  'CSRF3-Token'?: string;
  [key: string]: string | undefined;
}
