import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from './api';

interface ClassroomRoom {
    classroomId: number;
    role: string;
}

class SocketService {
    private socket: Socket | null = null;
    private userId: number | null = null;
    // Track ALL rooms so every one of them is re-joined after a reconnect,
    // regardless of how many classrooms / batches the user belongs to.
    private classroomRooms: ClassroomRoom[] = [];
    private batchRooms: number[] = [];
    private contestRooms: number[] = [];

    /** Re-emit join events for every tracked room. Called on every (re)connect. */
    private rejoinAllRooms() {
        if (this.userId) {
            this.socket?.emit('join_user', { user_id: this.userId });
        }
        this.classroomRooms.forEach(({ classroomId, role }) => {
            this.socket?.emit('join_classroom', { classroom_id: classroomId, role });
        });
        this.batchRooms.forEach(batchId => {
            this.socket?.emit('join_batch', { batch_id: batchId });
        });
        this.contestRooms.forEach(id => {
            this.socket?.emit('join_contest', { contest_id: id });
        });
    }

    connect(userId: number, role: string) {
        // If socket exists
        if (this.socket) {
            // If user changed, hard disconnect and reset
            if (this.userId !== userId) {
                this.socket.disconnect();
                this.socket = null;
                this.classroomRooms = [];
                this.batchRooms = [];
                this.contestRooms = [];
            } else {
                // Same user – reconnect if needed, then re-join all rooms
                if (!this.socket.connected) {
                    this.socket.connect();
                } else {
                    // Already connected: re-join rooms immediately so any
                    // newly-added classrooms/batches are reflected right away.
                    this.rejoinAllRooms();
                }
                this.userId = userId;
                return this.socket;
            }
        }

        this.userId = userId;
        this.socket = io(API_BASE_URL, {
            transports: ['websocket', 'polling'],
            withCredentials: true,
            reconnection: true,
            reconnectionAttempts: 10,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 5000
        });

        // On every (re)connect: re-join the user room and ALL tracked
        // classroom / batch rooms so no student misses a broadcast.
        this.socket.on('connect', () => {
            console.log('Socket connected – re-joining all rooms');
            this.rejoinAllRooms();
        });

        this.socket.on('disconnect', (reason) => {
            console.log('Disconnected from WebSocket server:', reason);
        });

        this.socket.on('connect_error', (error) => {
            console.error('WebSocket connection error:', error);
        });

        return this.socket;
    }

    joinClassroom(classroomId: number, role: string) {
        // Upsert: update role if already tracked, otherwise add
        const existing = this.classroomRooms.find(r => r.classroomId === classroomId);
        if (existing) {
            existing.role = role;
        } else {
            this.classroomRooms.push({ classroomId, role });
        }
        if (this.socket?.connected) {
            this.socket.emit('join_classroom', { classroom_id: classroomId, role });
        }
    }

    joinBatch(batchId: number) {
        if (!this.batchRooms.includes(batchId)) {
            this.batchRooms.push(batchId);
        }
        if (this.socket?.connected) {
            this.socket.emit('join_batch', { batch_id: batchId });
        }
    }

    joinContest(contestId: number) {
        if (!this.contestRooms.includes(contestId)) {
            this.contestRooms.push(contestId);
        }
        if (this.socket?.connected) {
            this.socket.emit('join_contest', { contest_id: contestId });
        }
    }

    leaveContest(contestId: number) {
        this.contestRooms = this.contestRooms.filter(id => id !== contestId);
        if (this.socket?.connected) {
            this.socket.emit('leave_contest', { contest_id: contestId });
        }
    }

    leaveClassroom(classroomId?: number) {
        if (classroomId !== undefined) {
            this.classroomRooms = this.classroomRooms.filter(r => r.classroomId !== classroomId);
        } else {
            // Legacy: clear all (kept for backward-compat with old callers)
            this.classroomRooms = [];
        }
    }

    leaveBatch(batchId?: number) {
        if (batchId !== undefined) {
            this.batchRooms = this.batchRooms.filter(id => id !== batchId);
        } else {
            this.batchRooms = [];
        }
    }

    getSocket() {
        return this.socket;
    }

    disconnect() {
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
            this.userId = null;
            this.classroomRooms = [];
            this.batchRooms = [];
            this.contestRooms = [];
        }
    }
}

export const socketService = new SocketService();
