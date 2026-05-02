import { Body, ForbiddenException, Injectable, Param } from '@nestjs/common';
import { GetDecodedToken } from 'src/auth/decorator';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateClassroomDto, CreateLiveCodingSessionDto } from './dto';

@Injectable()
export class FacultyService {
  constructor(private prisma: PrismaService) {}

  async getFC(@GetDecodedToken() user: { id: number; email: string }) {
    try {
      const faculty = await this.prisma.faculty.findUnique({
        where: {
          employeeID: user.id,
        },
        omit: {
          password: true,
        },
      });

      if (!faculty) throw new ForbiddenException('User Not Found');

      return faculty;
    } catch (error) {
      console.log(error);
    }
  }

  async createClassroom(
    @Body() body: CreateClassroomDto,
    @GetDecodedToken() user: { id: number; email: string },
  ) {
    try {
      const classroom = await this.prisma.classroom.create({
        data: {
          course: body.course,
          semester: body.semester,
          faculty: { connect: { employeeID: user.id } },
          batches: {
            create: body.batches.map((batch) => ({
              batch: {
                connectOrCreate: {
                  where: {
                    semester_batchId: {
                      semester: batch.semester,
                      batchId: batch.batchId,
                    },
                  },
                  create: { semester: batch.semester, batchId: batch.batchId },
                },
              },
            })),
          },
        },
        include: { batches: true },
      });

      if (!classroom) throw new Error('Something went wrong');

      return classroom;
    } catch (error) {
      console.log(error);
    }
  }

  async getClassrooms(@GetDecodedToken() user: { id: number; email: string }) {
    try {
      const classrooms = this.prisma.classroom.findMany({
        where: {
          facultyID: user.id,
        },
        include: {
          batches: true,
        },
      });

      return classrooms;
    } catch (error) {
      console.log(error);
    }
  }

  async getClassroom(@Param() params: any) {
    try {
      const classroom = await this.prisma.classroom.findUnique({
        where: {
          id: Number(params.id),
        },
        include: {
          batches: true,
          sessions: {
            include: {
              questions: {
                include: {
                  testCases: true,
                },
              },
              faculty: {
                select: {
                  employeeID: true,
                  firstName: true,
                  lastName: true,
                  email: true,
                },
              },
              _count: {
                select: {
                  students: true,
                  submissions: true,
                },
              },
            },
            orderBy: {
              createdAt: 'desc',
            },
          },
        },
      });

      if (!classroom) throw new Error('Not Found');
      return classroom;
    } catch (error) {
      console.log(error);
    }
  }

  async createLiveCodingSession(
    @Body() body: CreateLiveCodingSessionDto,
    @GetDecodedToken() user: { id: number; email: string },
  ) {
    try {
      // Calculate total score from all questions
      const totalScore = body.questions.reduce(
        (sum, question) => sum + question.score,
        0,
      );

      // Create the live coding session with nested questions and test cases
      const session = await this.prisma.liveCodingSession.create({
        data: {
          title: body.title,
          description: body.description,
          startTime: body.startTime,
          endTime: body.endTime,
          totalScore: totalScore,
          classroom: { connect: { id: body.classroomId } },
          faculty: { connect: { employeeID: user.id } },
          questions: {
            create: body.questions.map((question) => ({
              title: question.title,
              description: question.description,
              score: question.score,
              testCases: {
                create: question.testCases.map((testCase) => ({
                  input: testCase.input,
                  expectedOutput: testCase.expectedOutput,
                  isHidden: testCase.isHidden,
                })),
              },
            })),
          },
        },
        include: {
          questions: {
            include: {
              testCases: true,
            },
          },
          classroom: true,
          faculty: {
            select: {
              employeeID: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
      });

      if (!session) throw new Error('Failed to create session');

      return session;
    } catch (error) {
      console.log(error);
      throw error;
    }
  }

  async getSessionSubmissions(sessionId: string) {
    try {
      const id = Number(sessionId);

      // Fetch session with questions
      const session = await this.prisma.liveCodingSession.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          description: true,
          startTime: true,
          endTime: true,
          totalScore: true,
          isActive: true,
          questions: {
            select: {
              id: true,
              title: true,
              score: true,
            },
          },
        },
      });

      if (!session) throw new Error('Session not found');

      // Fetch all submissions for this session
      const submissions = await this.prisma.codeSubmission.findMany({
        where: { sessionId: id },
        include: {
          student: {
            select: {
              sap: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
          question: {
            select: {
              id: true,
              title: true,
              score: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return {
        session,
        submissions,
      };
    } catch (error) {
      console.log(error);
      throw error;
    }
  }
}
