import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { 
  BookOpen, 
  FileText, 
  TrendingUp, 
  BarChart3,
  Calculator,
  ArrowRight
} from 'lucide-react';

const Accounting = () => {
  const navigate = useNavigate();

  const modules = [
    {
      title: 'Hesap Planı',
      description: 'Tek Düzen Hesap Planı - Varlık, Borç, Özkaynak, Gelir, Gider hesapları',
      icon: BookOpen,
      color: 'blue',
      path: '/accounting/chart-of-accounts'
    },
    {
      title: 'Yevmiye Defteri',
      description: 'Çift kayıt sistemi ile muhasebe kayıtları ve işlemleri',
      icon: FileText,
      color: 'green',
      path: '/accounting/journal-entries'
    },
    {
      title: 'Mizan',
      description: 'Hesap bazında borç-alacak toplamları ve bakiyeler',
      icon: Calculator,
      color: 'purple',
      path: '/accounting/trial-balance'
    },
    {
      title: 'Bilanço',
      description: 'Dönem sonu mali durum tablosu - Aktif ve Pasif',
      icon: BarChart3,
      color: 'orange',
      path: '/accounting/balance-sheet'
    },
    {
      title: 'Gelir Tablosu',
      description: 'Dönemsel kar-zarar durumu, gelir ve gider analizi',
      icon: TrendingUp,
      color: 'red',
      path: '/accounting/income-statement'
    }
  ];

  const colorClasses = {
    blue: {
      bg: 'bg-blue-50 hover:bg-blue-100',
      border: 'border-blue-200',
      text: 'text-blue-900',
      icon: 'text-blue-600'
    },
    green: {
      bg: 'bg-green-50 hover:bg-green-100',
      border: 'border-green-200',
      text: 'text-green-900',
      icon: 'text-green-600'
    },
    purple: {
      bg: 'bg-purple-50 hover:bg-purple-100',
      border: 'border-purple-200',
      text: 'text-purple-900',
      icon: 'text-purple-600'
    },
    orange: {
      bg: 'bg-orange-50 hover:bg-orange-100',
      border: 'border-orange-200',
      text: 'text-orange-900',
      icon: 'text-orange-600'
    },
    red: {
      bg: 'bg-red-50 hover:bg-red-100',
      border: 'border-red-200',
      text: 'text-red-900',
      icon: 'text-red-600'
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Muhasebe Sistemi</h1>
          <p className="text-gray-600 mt-1">Profesyonel çift kayıt muhasebe yönetimi</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {modules.map((module) => {
          const Icon = module.icon;
          const colors = colorClasses[module.color];
          
          return (
            <Card
              key={module.path}
              className={`${colors.bg} ${colors.border} border-2 cursor-pointer transition-all duration-200 hover:shadow-lg`}
              onClick={() => navigate(module.path)}
            >
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className={`p-3 rounded-lg ${colors.icon} bg-white`}>
                    <Icon className="w-8 h-8" />
                  </div>
                  <ArrowRight className={`w-5 h-5 ${colors.icon}`} />
                </div>
                <CardTitle className={`${colors.text} mt-4`}>
                  {module.title}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-700">
                  {module.description}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="bg-gradient-to-r from-blue-50 to-purple-50 border-2 border-blue-200">
        <CardHeader>
          <CardTitle className="text-blue-900">📊 Muhasebe Sistemi Hakkında</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3 text-sm text-gray-700">
            <p>
              <strong>Çift Kayıt Sistemi:</strong> Tüm işlemler hem borç hem de alacak tarafına kaydedilir. 
              Bu sayede matematiksel denge her zaman korunur.
            </p>
            <p>
              <strong>Tek Düzen Hesap Planı:</strong> Türk vergi sistemine uygun standart hesap kodları kullanılır:
            </p>
            <ul className="list-disc list-inside space-y-1 ml-4">
              <li><strong>100-299:</strong> Varlıklar (Kasa, Banka, Alacaklar, Stok, Demirbaş)</li>
              <li><strong>300-499:</strong> Yükümlülükler (Borçlar, Krediler, Ödenecek Vergiler)</li>
              <li><strong>500-599:</strong> Özkaynak (Sermaye, Yedekler, Kar/Zarar)</li>
              <li><strong>600-699:</strong> Gelirler (Satışlar, Diğer Gelirler)</li>
              <li><strong>700-799:</strong> Giderler (İşçilik, Genel Giderler, Finansman)</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Accounting;
