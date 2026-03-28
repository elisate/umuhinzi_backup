import { Request, Response } from 'express';
import * as ContactMessageModel from '../models/contactMessageModel';
import { sendAdminNotification } from '../services/emailService';
import { createAdminNotification } from '../models/adminNotificationModel';

export const submitMessage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, email, message } = req.body;

    if (!name || !email || !message) {
      res.status(400).json({ 
        message: 'Name, email, and message are required' 
      });
      return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      res.status(400).json({ 
        message: 'Please provide a valid email address' 
      });
      return;
    }

    // Check email domain has proper format
    const domain = email.split('@')[1];
    if (!domain || domain.split('.').length < 2) {
      res.status(400).json({ 
        message: 'Please provide a valid email domain' 
      });
      return;
    }

    const newMessage = await ContactMessageModel.createMessage({
      name,
      email,
      message
    });

    // Send email notification to all admins
    try {
      await sendAdminNotification(
        'New Contact Message',
        `
        <h3>New Message from ${name}</h3>
        <p><strong>Email:</strong> ${email}</p>
        <p><strong>Message:</strong></p>
        <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px; margin: 10px 0;">
          <p>${message}</p>
        </div>
        <p>You can reply to this message by clicking the button below.</p>
        `
      );

      // Create admin notification in database
      await createAdminNotification({
        user_id: null,
        type: 'contact_message',
        title: `New message from ${name}`,
        message: `${name} (${email}) sent: "${message.substring(0, 100)}${message.length > 100 ? '...' : ''}"`,
        status: 'unread'
      });

      console.log('Email notification sent to all admins for new contact message');
    } catch (emailError) {
      console.error('Failed to send admin notification email:', emailError);
      // Don't fail the request if email fails
    }

    res.status(201).json({
      message: 'Message sent successfully',
      data: newMessage
    });
  } catch (error) {
    console.error('Error submitting message:', error);
    res.status(500).json({ 
      message: 'Failed to submit message',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};

export const getAllMessages = async (_req: Request, res: Response): Promise<void> => {
  try {
    const messages = await ContactMessageModel.getAllMessages();
    res.status(200).json({
      success: true,
      data: messages
    });
  } catch (error) {
    console.error('Error fetching messages:', error);
    res.status(500).json({ 
      message: 'Failed to fetch messages',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};

export const getMessageById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const message = await ContactMessageModel.getMessageById(id);

    if (!message) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    res.status(200).json({
      success: true,
      data: message
    });
  } catch (error) {
    console.error('Error fetching message:', error);
    res.status(500).json({ 
      message: 'Failed to fetch message',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};

export const markAsRead = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const updatedMessage = await ContactMessageModel.updateMessageStatus(
      id,
      'read'
    );

    if (!updatedMessage) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Message marked as read',
      data: updatedMessage
    });
  } catch (error) {
    console.error('Error updating message:', error);
    res.status(500).json({ 
      message: 'Failed to update message',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};

export const deleteMessage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const deletedMessage = await ContactMessageModel.deleteMessage(id);

    if (!deletedMessage) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Message deleted successfully',
      data: deletedMessage
    });
  } catch (error) {
    console.error('Error deleting message:', error);
    res.status(500).json({ 
      message: 'Failed to delete message',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};

export const getUnreadCount = async (_req: Request, res: Response): Promise<void> => {
  try {
    const count = await ContactMessageModel.getUnreadCount();
    res.status(200).json({
      success: true,
      count
    });
  } catch (error) {
    console.error('Error fetching unread count:', error);
    res.status(500).json({ 
      message: 'Failed to fetch unread count',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};

export const replyToMessage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { replyMessage } = req.body;
    const adminEmail = (req.user as any)?.email || 'Admin';
    const adminName = (req.user as any)?.name || 'Admin';
    const adminId = (req.user as any)?.id;

    if (!replyMessage) {
      res.status(400).json({ message: 'Reply message is required' });
      return;
    }

    // Get the original message
    const originalMessage = await ContactMessageModel.getMessageById(id);
    
    if (!originalMessage) {
      res.status(404).json({ message: 'Message not found' });
      return;
    }

    // Send reply email to the user
    const nodemailer = require('nodemailer');
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
      }
    });

    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: originalMessage.email,
      subject: `Re: Your message to UmuhinziHub`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #0FA958;">Reply from UmuhinziHub Admin</h2>
          <p>Hello ${originalMessage.name},</p>
          <p>Thank you for contacting us. Here's our response:</p>
          <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px; margin: 20px 0;">
            <p>${replyMessage}</p>
          </div>
          <hr style="margin: 20px 0; border: none; border-top: 1px solid #ddd;">
          <p style="color: #666;"><strong>Your original message:</strong></p>
          <p style="color: #888;">"${originalMessage.message}"</p>
          <hr style="margin-top: 30px; border: none; border-top: 1px solid #ddd;">
          <p style="color: #888; font-size: 12px;">
            Best regards,<br>
            UmuhinziHub Team
          </p>
        </div>
      `
    });

    // Create notification for the admin who replied
    await createAdminNotification({
      user_id: adminId || 'admin',
      type: 'message_reply',
      title: 'Message Reply Sent',
      message: `You replied to ${originalMessage.name}'s message: "${replyMessage.substring(0, 100)}${replyMessage.length > 100 ? '...' : ''}"`,
      status: 'unread'
    });

    // Send confirmation email to the admin
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: adminEmail,
      subject: 'Reply Sent - UmuhinziHub',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #0FA958;">Reply Confirmation</h2>
          <p>Hello ${adminName},</p>
          <p>Your reply has been successfully sent to <strong>${originalMessage.name}</strong> (${originalMessage.email}).</p>
          <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px; margin: 20px 0;">
            <p><strong>Your Reply:</strong></p>
            <p>${replyMessage}</p>
          </div>
          <p style="color: #666;"><strong>Original Message:</strong></p>
          <p style="color: #888;">"${originalMessage.message}"</p>
        </div>
      `
    });

    // Mark message as read
    await ContactMessageModel.updateMessageStatus(id, 'read');

    res.status(200).json({
      success: true,
      message: 'Reply sent successfully'
    });
  } catch (error) {
    console.error('Error replying to message:', error);
    res.status(500).json({ 
      message: 'Failed to send reply',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};
