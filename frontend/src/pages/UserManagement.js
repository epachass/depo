import { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Plus, Trash2, Edit2, Shield, UserCircle2 } from 'lucide-react';

const API = process.env.REACT_APP_BACKEND_URL;

const UserManagement = () => {
  const [users, setUsers] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    full_name: '',
    tc_kimlik_no: '',
    telefon: '',
    role: 'muhasebe'
  });

  const roleLabels = {
    admin: 'Admin',
    muhasebe: 'Muhasebe',
    saha: 'Saha Personeli',
    avukat: 'Avukat',
    on_muhasebe: 'Ön Muhasebe Uzmanı',
    genel_sekreter: 'Genel Sekreter'
  };

  const roleColors = {
    admin: 'bg-red-100 text-red-800',
    muhasebe: 'bg-blue-100 text-blue-800',
    saha: 'bg-green-100 text-green-800',
    avukat: 'bg-purple-100 text-purple-800',
    on_muhasebe: 'bg-cyan-100 text-cyan-800',
    genel_sekreter: 'bg-amber-100 text-amber-800'
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/api/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setUsers(response.data);
    } catch (error) {
      console.error('Kullanıcılar yüklenemedi:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      const token = localStorage.getItem('token');
      
      if (editingUser) {
        // Update user
        await axios.put(
          `${API}/users/${editingUser.id}`,
          {
            full_name: formData.full_name,
            email: formData.email,
            tc_kimlik_no: formData.tc_kimlik_no,
            telefon: formData.telefon,
            role: formData.role
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        alert('Kullanıcı güncellendi!');
      } else {
        // Create new user
        await axios.post(
          `${API}/users`,
          formData,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        alert('Kullanıcı eklendi!');
      }
      
      setShowForm(false);
      setEditingUser(null);
      setFormData({
        username: '',
        email: '',
        password: '',
        full_name: '',
        tc_kimlik_no: '',
        telefon: '',
        role: 'muhasebe'
      });
      fetchUsers();
    } catch (error) {
      alert(error.response?.data?.detail || 'Bir hata oluştu');
    }
  };

  const handleDelete = async (userId, username) => {
    if (!window.confirm(`${username} kullanıcısını silmek istediğinizden emin misiniz?`)) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API}/api/users/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      alert('Kullanıcı silindi');
      fetchUsers();
    } catch (error) {
      alert(error.response?.data?.detail || 'Kullanıcı silinemedi');
    }
  };

  const handleEdit = (user) => {
    setEditingUser(user);
    setFormData({
      username: user.username,
      email: user.email,
      password: '',
      full_name: user.full_name,
      tc_kimlik_no: user.tc_kimlik_no || '',
      telefon: user.telefon || '',
      role: user.role
    });
    setShowForm(true);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingUser(null);
    setFormData({
      username: '',
      email: '',
      password: '',
      full_name: '',
      tc_kimlik_no: '',
      telefon: '',
      role: 'muhasebe'
    });
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-gray-900">Kullanıcı Yönetimi</h1>
        <Button onClick={() => setShowForm(true)} className="bg-orange-600 hover:bg-orange-700">
          <Plus className="w-4 h-4 mr-2" />
          Yeni Kullanıcı
        </Button>
      </div>

      {showForm && (
        <Card className="border-2 border-orange-500">
          <CardHeader className="bg-orange-50">
            <CardTitle className="text-orange-900">
              {editingUser ? 'Kullanıcı Düzenle' : 'Yeni Kullanıcı Ekle'}
            </CardTitle>
          </CardHeader>
          <CardContent className="mt-4">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="username">Kullanıcı Adı *</Label>
                  <Input
                    id="username"
                    value={formData.username}
                    onChange={(e) => setFormData({...formData, username: e.target.value})}
                    required
                    disabled={editingUser !== null}
                    className="disabled:opacity-50"
                  />
                </div>
                <div>
                  <Label htmlFor="full_name">Ad Soyad *</Label>
                  <Input
                    id="full_name"
                    value={formData.full_name}
                    onChange={(e) => setFormData({...formData, full_name: e.target.value})}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="tc_kimlik_no">TC Kimlik No *</Label>
                  <Input
                    id="tc_kimlik_no"
                    value={formData.tc_kimlik_no}
                    onChange={(e) => setFormData({...formData, tc_kimlik_no: e.target.value})}
                    required
                    maxLength={11}
                    placeholder="12345678901"
                  />
                </div>
                <div>
                  <Label htmlFor="telefon">Telefon *</Label>
                  <Input
                    id="telefon"
                    value={formData.telefon}
                    onChange={(e) => setFormData({...formData, telefon: e.target.value})}
                    required
                    placeholder="+90 532 123 45 67"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="email">Email *</Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({...formData, email: e.target.value})}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="password">Şifre {!editingUser && '*'}</Label>
                  <Input
                    id="password"
                    type="password"
                    value={formData.password}
                    onChange={(e) => setFormData({...formData, password: e.target.value})}
                    required={!editingUser}
                    placeholder={editingUser ? "Değiştirmek için girin" : ""}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="role">Rol *</Label>
                <select
                  id="role"
                  value={formData.role}
                  onChange={(e) => setFormData({...formData, role: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
                  required
                >
                  <option value="admin">Admin</option>
                  <option value="muhasebe">Muhasebe</option>
                  <option value="on_muhasebe">Ön Muhasebe Uzmanı</option>
                  <option value="genel_sekreter">Genel Sekreter</option>
                  <option value="avukat">Avukat</option>
                  <option value="saha">Saha Personeli</option>
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  {formData.role === 'admin' && '• Tüm sayfalara ve işlemlere tam erişim'}
                  {formData.role === 'muhasebe' && '• Finans, Faturalar, Alacaklar, Borçlar - Tam Erişim'}
                  {formData.role === 'on_muhasebe' && '• Gelir/Gider ekleme, Fatura oluşturma, Banka görüntüleme'}
                  {formData.role === 'genel_sekreter' && '• Tüm sayfaları görüntüleme, Rapor indirme (Düzenleme yok)'}
                  {formData.role === 'avukat' && '• Dashboard, Davalar (Tam Erişim), Fatura görüntüleme'}
                  {formData.role === 'saha' && '• Dashboard ve Fatura görüntüleme'}
                </p>
              </div>

              <div className="flex gap-3">
                <Button type="submit" className="bg-green-600 hover:bg-green-700">
                  {editingUser ? 'Güncelle' : 'Ekle'}
                </Button>
                <Button type="button" onClick={handleCancel} variant="outline">
                  İptal
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="bg-gray-50">
          <CardTitle className="flex items-center">
            <UserCircle2 className="w-6 h-6 mr-2 text-orange-600" />
            Kullanıcılar
          </CardTitle>
        </CardHeader>
        <CardContent className="mt-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kullanıcı Adı</TableHead>
                <TableHead>Ad Soyad</TableHead>
                <TableHead>TC Kimlik No</TableHead>
                <TableHead>Telefon</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead>Kayıt Tarihi</TableHead>
                <TableHead className="text-right">İşlemler</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">{user.username}</TableCell>
                  <TableCell>{user.full_name}</TableCell>
                  <TableCell className="text-gray-600">{user.tc_kimlik_no || '-'}</TableCell>
                  <TableCell className="text-gray-600">{user.telefon || '-'}</TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${roleColors[user.role]}`}>
                      {user.role === 'admin' && <Shield className="w-3 h-3 inline mr-1" />}
                      {roleLabels[user.role]}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${user.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                      {user.is_active ? 'Aktif' : 'Pasif'}
                    </span>
                  </TableCell>
                  <TableCell>{new Date(user.created_at).toLocaleDateString('tr-TR')}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEdit(user)}
                      title="Düzenle"
                    >
                      <Edit2 className="w-4 h-4 text-blue-600" />
                    </Button>
                    {user.role !== 'admin' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(user.id, user.username)}
                        title="Sil"
                      >
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          
          {users.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              Henüz kullanıcı eklenmemiş
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default UserManagement;
